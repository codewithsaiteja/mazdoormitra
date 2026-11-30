import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { checkRateLimit } from '@/lib/rateLimit.js';
import { processWorkerVoiceMessage } from '@/services/aiAgent.js';
import { calculateLedgerSummary, calculateNetDue, groupLogsByContractor } from '@/services/wageCalculator.js';
import { getLocalTodayDate } from '@/services/entityExtractor.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { resolveLangCode } from '@/i18n/index.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request, ['WORKER']);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const rate = checkRateLimit(request, `chat:${auth.user.id}`, 60, 60_000);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: 'Rate limit exceeded' }, { status: 429 });
    }

    const body = await request.json();
    const userPrefLang = auth.user.languagePreference?.language || auth.user.language || 'en';
    const resolvedLang = resolveLangCode(body.lang || userPrefLang);
    const {
      message = '',
      sessionContext = {},
      selectedContractorId = null,
      audioUrl = null,
      asrConfidence = null,
      noiseMetrics = null,
      simulateNoise = false,
    } = body;
    const lang = resolvedLang;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json({ success: false, error: 'Message text is required' }, { status: 400 });
    }

    const workerId = auth.user.id;
    const activeSessionId = sessionContext.sessionId || 'session_default';

    // Fetch worker's own records, conversation history & registered contractors from DB
    const [workLogs, payments, advances, registeredContractors, recentConversation] = await Promise.all([
      prisma.workLog.findMany({ where: { workerId }, orderBy: { date: 'desc' } }),
      prisma.payment.findMany({ where: { workerId } }),
      prisma.advance.findMany({ where: { workerId } }),
      prisma.user.findMany({
        where: { role: 'CONTRACTOR', isActive: true },
        select: { id: true, name: true, phone: true, firmName: true },
      }),
      prisma.conversation.findMany({
        where: { workerId, sessionId: activeSessionId },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: { role: true, content: true },
      }),
    ]);

    const summary = calculateLedgerSummary(workLogs, payments, advances);
    const contractorGroups = groupLogsByContractor(workLogs, payments, advances);
    const contractorBalances = Object.values(contractorGroups);

    const selectedContractor = selectedContractorId
      ? registeredContractors.find((c) => c.id === selectedContractorId) || null
      : null;

    const ledgerData = {
      totalBalance: summary.totalOutstandingBalance,
      verifiedWages: summary.verifiedWages,
      pendingWages: summary.pendingWages,
      contractorBalances,
      recentLogs: workLogs.slice(0, 5),
    };

    const agentResult = await processWorkerVoiceMessage({
      message,
      lang,
      strictLanguage: true,
      conversationHistory: [...recentConversation].reverse(),
      sessionContext,
      ledgerData,
      registeredContractors,
      selectedContractor,
      asrConfidence,
      noiseMetrics,
      simulateNoise,
    });

    // If confirmed by worker, create slip inside a database transaction
    if (agentResult.action === 'CREATE_WORK_LOG' && agentResult.payload) {
      const payload = agentResult.payload;

      const hours = Math.max(0, Number(payload.hours) || 8);
      const overtimeHours = Math.max(0, Number(payload.overtimeHours) || 0);
      const dailyRateInr = Math.max(0, Number(payload.dailyRateInr) || 0);
      const overtimeInr = Math.max(0, Number(payload.overtimeInr) || 0);
      const advanceInr = Math.max(0, Number(payload.advanceInr) || 0);

      if (hours > 24 || overtimeHours > 24) {
        return NextResponse.json({ success: false, error: 'Hours cannot exceed 24 in one shift.' }, { status: 400 });
      }

      // Resolve target contractor from registered accounts
      let targetContractor =
        (payload.contractorId && registeredContractors.find((c) => c.id === payload.contractorId)) ||
        selectedContractor ||
        registeredContractors.find((c) =>
          payload.contractorName &&
          c.name.toLowerCase().includes(payload.contractorName.toLowerCase().split(' ')[0])
        );

      if (!targetContractor) {
        // Fallback only if there is at least one registered contractor; otherwise require selection
        if (registeredContractors.length === 1) {
          targetContractor = registeredContractors[0];
        } else {
          return NextResponse.json(
            {
              success: false,
              error: 'No matching registered contractor found. Please select a contractor from the dropdown.',
            },
            { status: 400 }
          );
        }
      }

      const netDueInr = calculateNetDue({ dailyRateInr, overtimeInr, advanceInr });
      const preservedTranscript =
        payload.transcript && payload.transcript.trim() ? payload.transcript.trim() : message.trim();

      const createdSlip = await prisma.$transaction(async (tx) => {
        const slip = await tx.workLog.create({
          data: {
            slipId: payload.slipId,
            workerId: auth.user.id,
            contractorId: targetContractor.id,
            workerName: auth.user.name,
            contractorName: targetContractor.name,
            site: payload.site || 'Construction Site',
            hours,
            overtimeHours,
            dailyRateInr,
            overtimeInr,
            advanceInr,
            netDueInr,
            audioUrl: audioUrl || null,
            transcript: preservedTranscript,
            language: lang,
            status: 'PENDING',
            date: payload.date || getLocalTodayDate(),
          },
        });

        if (advanceInr > 0) {
          await tx.advance.create({
            data: {
              workerId: auth.user.id,
              contractorId: targetContractor.id,
              workLogId: slip.id,
              amountInr: advanceInr,
              date: slip.date,
              reason: 'Advance recorded via Bolo voice assistant',
            },
          });
        }

        await tx.auditLog.create({
          data: {
            entityType: 'WorkLog',
            entityId: slip.id,
            action: 'CREATE',
            actorId: auth.user.id,
            actorRole: auth.user.role,
            newData: JSON.stringify({
              slipId: slip.slipId,
              netDueInr,
              status: 'PENDING',
              providerUsed: agentResult.providerUsed,
            }),
          },
        });

        return slip;
      });

      await dispatchNotification({
        recipientId: targetContractor.id,
        recipientName: targetContractor.name,
        recipientPhone: targetContractor.phone,
        title: `New Wage Slip: ${createdSlip.slipId}`,
        message: `${auth.user.name} submitted ${hours}h (${overtimeHours}h OT), advance ₹${advanceInr}. Net due: ₹${netDueInr}.`,
        relatedSlipId: createdSlip.slipId,
      });

      agentResult.cardData = createdSlip;
    }

    await prisma.conversation.createMany({
      data: [
        {
          workerId,
          sessionId: sessionContext.sessionId || 'session_default',
          role: 'user',
          content: message,
          audioUrl,
          intent: agentResult.intent,
          language: lang,
        },
        {
          workerId,
          sessionId: sessionContext.sessionId || 'session_default',
          role: 'assistant',
          content: agentResult.displayText,
          intent: agentResult.intent,
          language: lang,
        },
      ],
    });

    return NextResponse.json({ success: true, data: agentResult });
  } catch (error) {
    return safeServerError(error, 'chat');
  }
}
