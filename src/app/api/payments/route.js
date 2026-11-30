import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { getLocalTodayDate } from '@/services/entityExtractor.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

const VALID_METHODS = ['CASH', 'UPI', 'BANK_TRANSFER'];

export async function GET(request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const where =
      auth.user.role === 'WORKER'
        ? { workerId: auth.user.id }
        : { contractorId: auth.user.id };

    const payments = await prisma.payment.findMany({
      where,
      orderBy: { date: 'desc' },
    });
    return NextResponse.json({ success: true, data: payments });
  } catch (error) {
    return safeServerError(error, 'payments');
  }
}

export async function POST(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const {
      workerId,
      contractorId,
      amountInr,
      method = 'UPI',
      reference = `UPI/${Date.now().toString().slice(-8)}`,
      notes = 'Settlement payment',
      date = getLocalTodayDate(),
    } = body;

    const amount = Number(amountInr);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Payment amount must be a positive number greater than 0.' },
        { status: 400 }
      );
    }

    const normalizedMethod = String(method || 'UPI').toUpperCase();
    if (!VALID_METHODS.includes(normalizedMethod)) {
      return NextResponse.json(
        { success: false, error: `Invalid payment method. Allowed: ${VALID_METHODS.join(', ')}` },
        { status: 400 }
      );
    }

    let resolvedWorkerId = auth.user.role === 'WORKER' ? auth.user.id : workerId;
    let resolvedContractorId = auth.user.role === 'CONTRACTOR' ? auth.user.id : contractorId;

    if (!resolvedWorkerId || !resolvedContractorId) {
      return NextResponse.json(
        { success: false, error: 'Both worker and contractor IDs are required.' },
        { status: 400 }
      );
    }

    const [workerUser, contractorUser] = await Promise.all([
      prisma.user.findFirst({ where: { id: resolvedWorkerId, role: 'WORKER' } }),
      prisma.user.findFirst({ where: { id: resolvedContractorId, role: 'CONTRACTOR' } }),
    ]);

    if (!workerUser || !contractorUser) {
      return NextResponse.json(
        { success: false, error: 'Valid worker and contractor accounts are required.' },
        { status: 404 }
      );
    }

    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: {
          workerId: workerUser.id,
          contractorId: contractorUser.id,
          workerName: workerUser.name,
          contractorName: contractorUser.name,
          amountInr: Math.round(amount * 100) / 100,
          method: normalizedMethod,
          reference,
          notes,
          date,
          status: 'VERIFIED',
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'Payment',
          entityId: p.id,
          action: 'PAYMENT',
          actorId: auth.user.id,
          actorRole: auth.user.role,
          newData: JSON.stringify({ amountInr: amount, method: normalizedMethod, reference }),
        },
      });

      return p;
    });

    await dispatchNotification({
      recipientId: workerUser.id,
      recipientName: workerUser.name,
      recipientPhone: workerUser.phone,
      title: 'Payment Recorded',
      message: `${contractorUser.name} -> ₹${amount} (${normalizedMethod}). Ref: ${reference}.`,
    });

    return NextResponse.json({ success: true, data: payment });
  } catch (error) {
    return safeServerError(error, 'payments');
  }
}
