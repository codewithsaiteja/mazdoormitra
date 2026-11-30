import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { calculateNetDue } from '@/services/wageCalculator.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { id } = params;
    const workLog = await prisma.workLog.findFirst({
      where: {
        OR: [{ id }, { slipId: id }],
      },
      include: {
        verifications: { orderBy: { timestamp: 'desc' } },
        advances: true,
      },
    });

    if (!workLog) {
      return NextResponse.json({ success: false, error: 'Work log not found' }, { status: 404 });
    }

    // Ownership authorization
    if (workLog.workerId !== auth.user.id && workLog.contractorId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ success: true, data: workLog });
  } catch (error) {
    return safeServerError(error, 'worklogs/[id]');
  }
}

export async function PATCH(request, { params }) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request, ['WORKER']);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { id } = params;
    const body = await request.json();

    const existing = await prisma.workLog.findFirst({
      where: { OR: [{ id }, { slipId: id }] },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Work log not found' }, { status: 404 });
    }

    if (existing.workerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized: not the owner of this slip' }, { status: 403 });
    }

    if (body.status || body.workerId || body.contractorId || body.netDueInr !== undefined) {
      return NextResponse.json(
        { success: false, error: 'Direct updates to status, ownership, or netDueInr are prohibited.' },
        { status: 403 }
      );
    }

    if (existing.status !== 'PENDING') {
      return NextResponse.json(
        { success: false, error: `Cannot edit slip once status is ${existing.status}.` },
        { status: 409 }
      );
    }

    const updates = {};
    if (typeof body.site === 'string' && body.site.trim()) updates.site = body.site.trim();
    if (typeof body.transcript === 'string' && body.transcript.trim()) updates.transcript = body.transcript.trim();

    const numericFields = ['hours', 'overtimeHours', 'dailyRateInr', 'overtimeInr', 'advanceInr'];
    for (const field of numericFields) {
      if (body[field] !== undefined) {
        const val = Number(body[field]);
        if (!Number.isFinite(val) || val < 0) {
          return NextResponse.json({ success: false, error: `Invalid non-negative number for ${field}` }, { status: 400 });
        }
        updates[field] = val;
      }
    }

    const dailyRateInr = updates.dailyRateInr ?? existing.dailyRateInr;
    const overtimeInr = updates.overtimeInr ?? existing.overtimeInr;
    const advanceInr = updates.advanceInr ?? existing.advanceInr;
    updates.netDueInr = calculateNetDue({ dailyRateInr, overtimeInr, advanceInr });

    const workLog = await prisma.$transaction(async (tx) => {
      const updated = await tx.workLog.update({
        where: { id: existing.id },
        data: updates,
      });

      if (updates.advanceInr !== undefined) {
        await tx.advance.updateMany({
          where: { workLogId: existing.id },
          data: { amountInr: updates.advanceInr },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: 'WorkLog',
          entityId: existing.id,
          action: 'UPDATE',
          actorId: auth.user.id,
          actorRole: auth.user.role,
          oldData: JSON.stringify({
            hours: existing.hours,
            dailyRateInr: existing.dailyRateInr,
            overtimeInr: existing.overtimeInr,
            advanceInr: existing.advanceInr,
            netDueInr: existing.netDueInr,
          }),
          newData: JSON.stringify(updates),
        },
      });

      return updated;
    });

    return NextResponse.json({ success: true, data: workLog });
  } catch (error) {
    return safeServerError(error, 'worklogs/[id]');
  }
}
