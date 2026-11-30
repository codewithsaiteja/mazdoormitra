import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { normalizePhone } from '@/lib/password.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

/**
 * WhatsApp Cloud API Webhook Verification (GET)
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'mazdoormitra-webhook-verify';
  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
}

/**
 * WhatsApp / SMS Reply Webhook (POST)
 * Handles zero-app contractor replies: "1" (Confirm) or "2 <reason>" (Edit/Dispute)
 * Requires X-Webhook-Secret when WHATSAPP_WEBHOOK_SECRET is configured.
 */
export async function POST(request) {
  try {
    const secret = process.env.WHATSAPP_WEBHOOK_SECRET;
    if (secret) {
      const provided = request.headers.get('x-webhook-secret') || '';
      if (provided !== secret) {
        return NextResponse.json({ success: false, error: 'Invalid webhook secret' }, { status: 401 });
      }
    } else if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ success: false, error: 'WHATSAPP_WEBHOOK_SECRET required in production' }, { status: 503 });
    }

    const body = await request.json();
    const fromPhone = body.from || body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from || '';
    const replyText = (
      body.text ||
      body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body ||
      ''
    ).trim();
    const slipId = body.slipId || null;

    if (!fromPhone || !replyText) {
      return NextResponse.json({ success: false, error: 'from phone and reply text required' }, { status: 400 });
    }

    const normalized = normalizePhone(fromPhone);
    const contractor = await prisma.user.findFirst({
      where: {
        role: 'CONTRACTOR',
        OR: [{ phone: normalized }, { phone: fromPhone }],
      },
    });

    if (!contractor) {
      return NextResponse.json({ success: false, error: 'Contractor phone not registered' }, { status: 404 });
    }

    const workLog = await prisma.workLog.findFirst({
      where: {
        contractorId: contractor.id,
        status: 'PENDING',
        ...(slipId ? { slipId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!workLog) {
      return NextResponse.json({ success: false, error: 'No pending slip found for contractor' }, { status: 404 });
    }

    const isConfirm = /^1\b|^(haan|confirm|ok|yes)\b/i.test(replyText);
    const isEdit = /^2\b|^(edit|dispute|nahi|galat)\b/i.test(replyText);

    if (!isConfirm && !isEdit) {
      return NextResponse.json({
        success: false,
        error: 'Reply 1 to Confirm or 2 <reason> to Edit/Dispute.',
      }, { status: 400 });
    }

    const action = isConfirm ? 'CONFIRM' : 'DISPUTE';
    const newStatus = isConfirm ? 'VERIFIED' : 'DISPUTED';
    const cleanReason = isEdit
      ? replyText.replace(/^2\s*[:\-]?\s*/i, '').trim() || 'Contractor requested edit via WhatsApp/SMS'
      : 'Contractor replied 1 (Confirm) via WhatsApp/SMS';

    const updated = await prisma.$transaction(async (tx) => {
      const up = await tx.workLog.update({
        where: { id: workLog.id },
        data: {
          status: newStatus,
          confirmedAt: isConfirm ? new Date() : workLog.confirmedAt,
          disputedAt: isEdit ? new Date() : workLog.disputedAt,
          disputeReason: isEdit ? cleanReason : workLog.disputeReason,
        },
      });

      await tx.verification.create({
        data: {
          workLogId: workLog.id,
          contractorId: contractor.id,
          contractorName: contractor.name,
          action,
          originalNetDue: workLog.netDueInr,
          adjustedNetDue: workLog.netDueInr,
          reason: cleanReason,
          auditMeta: JSON.stringify({ via: 'WHATSAPP_WEBHOOK', rawReply: replyText }),
        },
      });

      return up;
    });

    const workerUser = await prisma.user.findUnique({ where: { id: workLog.workerId } });
    await dispatchNotification({
      recipientId: workLog.workerId,
      recipientName: workLog.workerName,
      recipientPhone: workerUser?.phone || '',
      title: isConfirm ? `Wage Slip Verified: ${workLog.slipId}` : `Wage Slip Disputed: ${workLog.slipId}`,
      message: `${contractor.name.split(' ')[0]} ji ne ₹${workLog.netDueInr} ${isConfirm ? 'confirm kar diya' : 'dispute kiya'}.`,
      relatedSlipId: workLog.slipId,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return safeServerError(error, 'webhooks/whatsapp');
  }
}
