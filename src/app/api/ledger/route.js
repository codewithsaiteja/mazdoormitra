import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth } from '@/lib/auth.js';
import { calculateLedgerSummary, groupLogsByContractor } from '@/services/wageCalculator.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const contractorParam = searchParams.get('contractorId');

    const logWhere = {};
    const payWhere = {};
    const advWhere = {};

    if (auth.user.role === 'WORKER') {
      logWhere.workerId = auth.user.id;
      payWhere.workerId = auth.user.id;
      advWhere.workerId = auth.user.id;
      if (contractorParam && contractorParam !== 'ALL') {
        logWhere.contractorId = contractorParam;
        payWhere.contractorId = contractorParam;
        advWhere.contractorId = contractorParam;
      }
    } else if (auth.user.role === 'CONTRACTOR') {
      logWhere.contractorId = auth.user.id;
      payWhere.contractorId = auth.user.id;
      advWhere.contractorId = auth.user.id;
    }

    const [workLogs, payments, advances] = await Promise.all([
      prisma.workLog.findMany({
        where: logWhere,
        include: {
          verifications: { orderBy: { timestamp: 'desc' } },
        },
        orderBy: { date: 'desc' },
      }),
      prisma.payment.findMany({
        where: payWhere,
        orderBy: { date: 'desc' },
      }),
      prisma.advance.findMany({
        where: advWhere,
        orderBy: { date: 'desc' },
      }),
    ]);

    const summary = calculateLedgerSummary(workLogs, payments, advances);
    const contractorGroups = groupLogsByContractor(workLogs, payments, advances);

    return NextResponse.json({
      success: true,
      user: auth.user,
      summary,
      contractorGroups,
      workLogs,
      payments,
      advances,
    });
  } catch (error) {
    return safeServerError(error, 'ledger');
  }
}
