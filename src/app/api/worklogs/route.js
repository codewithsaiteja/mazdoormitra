import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { calculateNetDue } from '@/services/wageCalculator.js';
import { getLocalTodayDate } from '@/services/entityExtractor.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

function isValidNonNegative(val) {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0;
}

export async function GET(request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const filter = searchParams.get('filter');
    const contractorParam = searchParams.get('contractorId');

    // Enforce strict role-based data ownership
    const where = {};
    if (auth.user.role === 'WORKER') {
      where.workerId = auth.user.id;
      if (contractorParam && contractorParam !== 'ALL') {
        where.contractorId = contractorParam;
      }
    } else if (auth.user.role === 'CONTRACTOR') {
      where.contractorId = auth.user.id;
    } else {
      return NextResponse.json({ success: false, error: 'Unsupported role' }, { status: 403 });
    }

    if (status && status !== 'ALL') where.status = status.toUpperCase();

    if (filter === 'today') {
      where.date = getLocalTodayDate();
    } else if (filter === 'week') {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      where.createdAt = { gte: weekAgo };
    } else if (filter === 'month') {
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      where.createdAt = { gte: monthAgo };
    }

    const workLogs = await prisma.workLog.findMany({
      where,
      include: {
        verifications: { orderBy: { timestamp: 'desc' } },
        advances: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, count: workLogs.length, data: workLogs });
  } catch (error) {
    return safeServerError(error, 'worklogs:GET');
  }
}

export async function POST(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request, ['WORKER']);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const {
      contractorId,
      worksiteId = null,
      site = 'Construction Site',
      hours = 8.0,
      overtimeHours = 0.0,
      dailyRateInr,
      overtimeInr = 0.0,
      advanceInr = 0.0,
      transcript,
      language = auth.user.language || 'en',
      audioUrl = null,
      date = getLocalTodayDate(),
    } = body;

    if (!contractorId) {
      return NextResponse.json({ success: false, error: 'Registered contractorId is required.' }, { status: 400 });
    }

    if (dailyRateInr === undefined || dailyRateInr === null) {
      return NextResponse.json({ success: false, error: 'dailyRateInr is required.' }, { status: 400 });
    }

    if (
      !isValidNonNegative(hours) ||
      !isValidNonNegative(overtimeHours) ||
      !isValidNonNegative(dailyRateInr) ||
      !isValidNonNegative(overtimeInr) ||
      !isValidNonNegative(advanceInr)
    ) {
      return NextResponse.json(
        { success: false, error: 'Hours, daily rate, overtime, and advance must be valid non-negative numbers.' },
        { status: 400 }
      );
    }

    if (Number(hours) > 24 || Number(overtimeHours) > 24) {
      return NextResponse.json(
        { success: false, error: 'Hours worked cannot exceed 24 hours in a shift.' },
        { status: 400 }
      );
    }

    const contractor = await prisma.user.findFirst({
      where: { id: contractorId, role: 'CONTRACTOR', isActive: true },
    });
    if (!contractor) {
      return NextResponse.json({ success: false, error: 'Target contractor account not found.' }, { status: 404 });
    }

    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const slipId = body.slipId || `SLIP-${new Date().getFullYear()}-${randomNum}`;

    // Idempotency guard for offline sync deduplication (scoped to worker)
    const existing = await prisma.workLog.findUnique({ where: { slipId } });
    if (existing) {
      if (existing.workerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'Slip ID conflict' }, { status: 409 });
      }
      return NextResponse.json({
        success: true,
        deduplicated: true,
        message: 'Work log already synchronized',
        data: existing,
      });
    }

    const netDueInr = calculateNetDue({
      dailyRateInr: Number(dailyRateInr),
      overtimeInr: Number(overtimeInr),
      advanceInr: Number(advanceInr),
    });

    const newLog = await prisma.$transaction(async (tx) => {
      const log = await tx.workLog.create({
        data: {
          slipId,
          workerId: auth.user.id,
          contractorId: contractor.id,
          worksiteId,
          workerName: auth.user.name,
          contractorName: contractor.name,
          site: String(site || 'Construction Site'),
          hours: Number(hours),
          overtimeHours: Number(overtimeHours),
          dailyRateInr: Number(dailyRateInr),
          overtimeInr: Number(overtimeInr),
          advanceInr: Number(advanceInr),
          netDueInr,
          audioUrl,
          transcript: transcript && String(transcript).trim() ? String(transcript).trim() : 'Shift submitted',
          language,
          status: 'PENDING',
          date,
        },
      });

      if (Number(advanceInr) > 0) {
        await tx.advance.create({
          data: {
            workerId: auth.user.id,
            contractorId: contractor.id,
            workLogId: log.id,
            amountInr: Number(advanceInr),
            date,
            reason: 'Advance deducted during shift',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: 'WorkLog',
          entityId: log.id,
          action: 'CREATE',
          actorId: auth.user.id,
          actorRole: auth.user.role,
          newData: JSON.stringify({ slipId, netDueInr, status: 'PENDING' }),
        },
      });

      return log;
    });

    await dispatchNotification({
      recipientId: contractor.id,
      recipientName: contractor.name,
      recipientPhone: contractor.phone,
      title: `New Wage Slip: ${slipId}`,
      message: `${auth.user.name} submitted ${date}: ${hours}h + ${overtimeHours}h OT, Advance ₹${advanceInr}. Net Due: ₹${netDueInr}.`,
      relatedSlipId: slipId,
    });

    return NextResponse.json({
      success: true,
      message: 'Work log created and queued for contractor verification.',
      data: newLog,
    });
  } catch (error) {
    return safeServerError(error, 'worklogs:POST');
  }
}
