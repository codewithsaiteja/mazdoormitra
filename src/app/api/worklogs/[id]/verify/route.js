import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { dispatchNotification } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

const CONTRACTOR_ACTIONS = ['CONFIRM', 'DISPUTE'];
const UNCONTESTED_ACTION = 'AUTO_UNCONTESTED';
const WORKER_ACTIONS = ['WORKER_ACCEPT', 'WORKER_CONTEST'];
const VALID_ACTIONS = [...CONTRACTOR_ACTIONS, UNCONTESTED_ACTION, ...WORKER_ACTIONS];

export async function POST(request, { params }) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }

    const auth = await requireAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { id } = params;
    const body = await request.json();
    const {
      action,
      adjustedNetDue = null,
      reason = null,
      disputeNotes = null,
      simulateNoReply = false,
    } = body;

    if (!action || !VALID_ACTIONS.includes(action)) {
      return NextResponse.json(
        { success: false, error: `Invalid action. Must be one of: ${VALID_ACTIONS.join(', ')}` },
        { status: 400 }
      );
    }

    const workLog = await prisma.workLog.findFirst({
      where: { OR: [{ id }, { slipId: id }] },
    });

    if (!workLog) {
      return NextResponse.json({ success: false, error: 'Work log not found' }, { status: 404 });
    }

    // Strict role & account ownership checks
    if (CONTRACTOR_ACTIONS.includes(action)) {
      if (auth.user.role !== 'CONTRACTOR' || workLog.contractorId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: only the assigned contractor can verify or dispute this slip.' },
          { status: 403 }
        );
      }
      if (workLog.status !== 'PENDING') {
        return NextResponse.json(
          { success: false, error: `Cannot perform ${action}: slip is already ${workLog.status}` },
          { status: 409 }
        );
      }
    }

    if (action === UNCONTESTED_ACTION) {
      const isAssignedContractor = auth.user.role === 'CONTRACTOR' && workLog.contractorId === auth.user.id;
      const isOwningWorker = auth.user.role === 'WORKER' && workLog.workerId === auth.user.id;
      if (!isAssignedContractor && !isOwningWorker) {
        return NextResponse.json({ success: false, error: 'Unauthorized for uncontested escalation.' }, { status: 403 });
      }
      if (workLog.status !== 'PENDING') {
        return NextResponse.json(
          { success: false, error: `Cannot mark uncontested: slip is already ${workLog.status}` },
          { status: 409 }
        );
      }
      const ageHours = (Date.now() - new Date(workLog.createdAt).getTime()) / (1000 * 60 * 60);
      const allowSim =
        Boolean(simulateNoReply) &&
        (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_SEED === 'true');
      if (isOwningWorker && ageHours < 24 && !allowSim) {
        return NextResponse.json(
          { success: false, error: '24-hour contractor grace window has not elapsed yet.' },
          { status: 409 }
        );
      }
    }

    if (WORKER_ACTIONS.includes(action)) {
      if (auth.user.role !== 'WORKER' || workLog.workerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: only the owning worker can respond to this dispute.' },
          { status: 403 }
        );
      }
      if (workLog.status !== 'DISPUTED') {
        return NextResponse.json(
          { success: false, error: 'Worker response requires slip status to be DISPUTED.' },
          { status: 409 }
        );
      }
    }

    if (action === 'DISPUTE' && (!reason || typeof reason !== 'string' || !reason.trim())) {
      return NextResponse.json({ success: false, error: 'Dispute reason is required.' }, { status: 400 });
    }

    if (adjustedNetDue !== null && adjustedNetDue !== undefined && adjustedNetDue !== '') {
      const parsedAdj = Number(adjustedNetDue);
      if (!Number.isFinite(parsedAdj) || parsedAdj < 0) {
        return NextResponse.json(
          { success: false, error: 'Adjusted settlement amount must be a valid non-negative number.' },
          { status: 400 }
        );
      }
    }

    const previousStatus = workLog.status;
    let newStatus = previousStatus;
    let confirmedAt = workLog.confirmedAt;
    let disputedAt = workLog.disputedAt;
    let newNetDue = workLog.netDueInr;
    let updatedDisputeNotes = disputeNotes || workLog.disputeNotes;
    let notifRecipientId = workLog.workerId;
    let notifRecipientName = workLog.workerName;
    let notifTitle = '';
    let notifMessage = '';

    if (action === 'CONFIRM') {
      newStatus = 'VERIFIED';
      confirmedAt = new Date();
      notifTitle = `Wage Slip Verified: ${workLog.slipId}`;
      notifMessage = `${auth.user.name} verified ₹${workLog.netDueInr} for ${workLog.date}.`;
    } else if (action === 'DISPUTE') {
      newStatus = 'DISPUTED';
      disputedAt = new Date();
      notifTitle = `Wage Slip Disputed: ${workLog.slipId}`;
      notifMessage = `${auth.user.name} disputed slip (${workLog.slipId}): "${reason.trim()}"`;
    } else if (action === 'AUTO_UNCONTESTED') {
      newStatus = 'UNCONTESTED';
      confirmedAt = new Date();
      updatedDisputeNotes = 'Marked SENT & UNCONTESTED (silence is not approval).';
      notifTitle = `Slip Uncontested: ${workLog.slipId}`;
      notifMessage = `Wage slip (${workLog.slipId}) marked SENT & UNCONTESTED.`;
    } else if (action === 'WORKER_ACCEPT') {
      newStatus = 'VERIFIED';
      confirmedAt = new Date();
      const settledAmt = workLog.disputedRate ?? workLog.netDueInr;
      updatedDisputeNotes = `Worker accepted proposed settlement of ₹${settledAmt} (Original claim ₹${workLog.netDueInr} preserved).`;
      newNetDue = settledAmt;
      notifRecipientId = workLog.contractorId;
      notifRecipientName = workLog.contractorName;
      notifTitle = `Dispute Resolved: ${workLog.slipId}`;
      notifMessage = `${auth.user.name} accepted settlement of ₹${settledAmt}.`;
    } else if (action === 'WORKER_CONTEST') {
      newStatus = 'DISPUTED';
      const noteText = reason?.trim() || 'Worker stands by original hours and voice evidence';
      updatedDisputeNotes = `Worker Reply: "${noteText}"`;
      notifRecipientId = workLog.contractorId;
      notifRecipientName = workLog.contractorName;
      notifTitle = `Worker Response: ${workLog.slipId}`;
      notifMessage = `${auth.user.name} replied on dispute: "${noteText}"`;
    }

    const { updatedLog, verificationRecord } = await prisma.$transaction(async (tx) => {
      const updated = await tx.workLog.update({
        where: { id: workLog.id },
        data: {
          status: newStatus,
          confirmedAt,
          disputedAt,
          netDueInr: newNetDue,
          disputeReason: action === 'DISPUTE' ? reason.trim() : workLog.disputeReason,
          disputedRate:
            action === 'DISPUTE' && adjustedNetDue !== null && adjustedNetDue !== undefined && adjustedNetDue !== ''
              ? Number(adjustedNetDue)
              : workLog.disputedRate,
          disputeNotes: updatedDisputeNotes,
        },
      });

      const ver = await tx.verification.create({
        data: {
          workLogId: workLog.id,
          contractorId: workLog.contractorId,
          contractorName: workLog.contractorName,
          action,
          originalNetDue: workLog.netDueInr,
          adjustedNetDue:
            adjustedNetDue !== null && adjustedNetDue !== undefined && adjustedNetDue !== ''
              ? Number(adjustedNetDue)
              : newNetDue,
          reason:
            reason?.trim() ||
            (action === 'CONFIRM' ? 'Contractor verified record' : 'Response recorded'),
          auditMeta: JSON.stringify({
            slipId: workLog.slipId,
            actorId: auth.user.id,
            actorRole: auth.user.role,
            actionAt: new Date().toISOString(),
            originalWorkerClaim: {
              hours: workLog.hours,
              overtimeHours: workLog.overtimeHours,
              dailyRateInr: workLog.dailyRateInr,
              overtimeInr: workLog.overtimeInr,
              advanceInr: workLog.advanceInr,
              netDueInr: workLog.netDueInr,
            },
          }),
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'WorkLog',
          entityId: workLog.id,
          action,
          actorId: auth.user.id,
          actorRole: auth.user.role,
          oldData: JSON.stringify({ status: previousStatus, netDueInr: workLog.netDueInr }),
          newData: JSON.stringify({ status: newStatus, netDueInr: newNetDue, reason, adjustedNetDue }),
        },
      });

      return { updatedLog: updated, verificationRecord: ver };
    });

    const recipientUser = await prisma.user.findUnique({ where: { id: notifRecipientId } });
    await dispatchNotification({
      recipientId: notifRecipientId,
      recipientName: notifRecipientName,
      recipientPhone: recipientUser?.phone || '',
      title: notifTitle,
      message: notifMessage,
      relatedSlipId: workLog.slipId,
    });

    return NextResponse.json({
      success: true,
      message: `Work log successfully marked as ${newStatus}`,
      data: updatedLog,
      verification: verificationRecord,
      ttsSpeakText: notifMessage,
    });
  } catch (error) {
    return safeServerError(error, 'worklogs/[id]/verify');
  }
}
