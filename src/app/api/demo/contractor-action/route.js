import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

const DEMO_CONTRACTOR_IDS = new Set(['contractor_ramesh_01', 'contractor_vikram_02']);

/**
 * Interactive Contractor Demo Handshake Endpoint (strictly disabled in production unless ALLOW_DEV_SEED=true).
 * Allows a signed-in worker to test the 1-tap Contractor WhatsApp/SMS confirmation or edit flow in the Contractor View tab
 * against seeded demo contractors without disabling strict role ownership on /api/worklogs/[id]/verify.
 */
export async function POST(request) {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_SEED !== 'true') {
      return NextResponse.json(
        { success: false, error: 'Demo contractor handshake is disabled in production.' },
        { status: 403 }
      );
    }

    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request, ['WORKER']);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { workLogId, action = 'CONFIRM', reason = '', adjustedNetDue = null } = body;

    if (!workLogId || !['CONFIRM', 'DISPUTE'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Valid workLogId and action (CONFIRM|DISPUTE) required.' }, { status: 400 });
    }

    const workLog = await prisma.workLog.findFirst({
      where: {
        OR: [{ id: workLogId }, { slipId: workLogId }],
        workerId: auth.user.id,
      },
    });

    if (!workLog) {
      return NextResponse.json({ success: false, error: 'Work log not found for this worker.' }, { status: 404 });
    }

    if (!DEMO_CONTRACTOR_IDS.has(workLog.contractorId) && process.env.ALLOW_DEV_SEED !== 'true') {
      return NextResponse.json(
        { success: false, error: 'Contractor View 1-tap demo only applies to demo contractor accounts.' },
        { status: 403 }
      );
    }

    if (workLog.status !== 'PENDING') {
      return NextResponse.json({ success: false, error: `Slip is already ${workLog.status}.` }, { status: 409 });
    }

    if (action === 'DISPUTE' && (!reason || !String(reason).trim())) {
      return NextResponse.json({ success: false, error: 'Dispute reason is required.' }, { status: 400 });
    }

    const newStatus = action === 'CONFIRM' ? 'VERIFIED' : 'DISPUTED';
    const parsedAdj =
      adjustedNetDue !== null && adjustedNetDue !== undefined && adjustedNetDue !== ''
        ? Number(adjustedNetDue)
        : null;

    const { updatedLog, verification } = await prisma.$transaction(async (tx) => {
      const updated = await tx.workLog.update({
        where: { id: workLog.id },
        data: {
          status: newStatus,
          confirmedAt: action === 'CONFIRM' ? new Date() : workLog.confirmedAt,
          disputedAt: action === 'DISPUTE' ? new Date() : workLog.disputedAt,
          disputeReason: action === 'DISPUTE' ? String(reason).trim() : workLog.disputeReason,
          disputedRate: action === 'DISPUTE' && Number.isFinite(parsedAdj) ? parsedAdj : workLog.disputedRate,
          disputeNotes:
            action === 'DISPUTE'
              ? `Contractor replied 2 (Edit) via WhatsApp/SMS Demo: "${String(reason).trim()}"`
              : workLog.disputeNotes,
        },
      });

      const ver = await tx.verification.create({
        data: {
          workLogId: workLog.id,
          contractorId: workLog.contractorId,
          contractorName: workLog.contractorName,
          action,
          originalNetDue: workLog.netDueInr,
          adjustedNetDue: Number.isFinite(parsedAdj) ? parsedAdj : workLog.netDueInr,
          reason:
            action === 'CONFIRM'
              ? 'Confirmed via Contractor View (Reply 1)'
              : String(reason).trim(),
          auditMeta: JSON.stringify({ via: 'CONTRACTOR_DEMO_VIEW', at: new Date().toISOString() }),
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'WorkLog',
          entityId: workLog.id,
          action,
          actorId: workLog.contractorId,
          actorRole: 'CONTRACTOR',
          oldData: JSON.stringify({ status: 'PENDING', netDueInr: workLog.netDueInr }),
          newData: JSON.stringify({ status: newStatus, reason, adjustedNetDue: parsedAdj }),
        },
      });

      return { updatedLog: updated, verification: ver };
    });

    const shortName = String(workLog.contractorName || 'Contractor').split(' ')[0];
    const spokenAlert =
      action === 'CONFIRM'
        ? `${shortName} ji ne ₹${workLog.netDueInr} confirm kar diya.`
        : `${shortName} ji ne slip ${workLog.slipId} edit/dispute bheja hai.`;

    await dispatchNotification({
      recipientId: workLog.workerId,
      recipientName: workLog.workerName,
      recipientPhone: auth.user.phone,
      title: action === 'CONFIRM' ? `Wage Slip Verified: ${workLog.slipId}` : `Wage Slip Disputed: ${workLog.slipId}`,
      message: spokenAlert,
      relatedSlipId: workLog.slipId,
    });

    return NextResponse.json({
      success: true,
      data: updatedLog,
      verification,
      spokenAlert,
    });
  } catch (error) {
    return safeServerError(error, 'demo/contractor-action');
  }
}
