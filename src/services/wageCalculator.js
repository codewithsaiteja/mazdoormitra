/**
 * MazdoorMitra Wage Calculation Service
 *
 * Canonical Financial Accounting Definitions (Zero Double-Counting):
 * 1. Shift Net Claim = Daily Wage + Overtime Earnings - Shift Advance (in WorkLog)
 * 2. Mutually Exclusive Status Buckets (sum strictly === totalNetClaimed = grossEarnings - workLogAdvances):
 *    - verifiedWages: VERIFIED shifts (sum of Shift Net Claim)
 *    - uncontestedWages: UNCONTESTED shifts (sum of Shift Net Claim)
 *    - pendingWages: PENDING shifts awaiting contractor action (sum of Shift Net Claim)
 *    - disputedClaimedWages: DISPUTED shifts (worker's original Shift Net Claim, preserved immutably)
 *    - disputedProposedWages: DISPUTED shifts evaluated at contractor's proposed counter-offer (or claimed if none)
 * 3. Ledger Deductions (never double-counting WorkLog-linked advances):
 *    - totalStandaloneAdvances: Advances where !workLogId
 *    - totalPaymentsReceived: Confirmed payments recorded
 * 4. Actionable Balances:
 *    - verifiedPayableBalance = max(0, (verifiedWages + uncontestedWages) - totalStandaloneAdvances - totalPaymentsReceived)
 *    - totalOutstandingBalance = max(0, totalNetClaimed - totalStandaloneAdvances - totalPaymentsReceived)
 */

function roundInr(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

export function calculateNetDue({ dailyRateInr = 0, overtimeInr = 0, advanceInr = 0 }) {
  const daily = Number(dailyRateInr) || 0;
  const ot = Number(overtimeInr) || 0;
  const advance = Number(advanceInr) || 0;

  return roundInr(daily + ot - advance);
}

export function calculateOvertimeAmount(overtimeHours = 0, hourlyRateInr = 0) {
  return roundInr((Number(overtimeHours) || 0) * (Number(hourlyRateInr) || 0));
}

export function calculateLedgerSummary(workLogs = [], payments = [], advances = []) {
  let totalBaseEarnings = 0;
  let totalOvertimeEarnings = 0;
  let totalWorkLogAdvances = 0;
  let totalNetClaimed = 0;

  let verifiedWages = 0;
  let uncontestedWages = 0;
  let pendingWages = 0;
  let disputedClaimedWages = 0;
  let disputedProposedWages = 0;

  let verifiedCount = 0;
  let pendingCount = 0;
  let disputedCount = 0;
  let uncontestedCount = 0;
  let totalHoursWorked = 0;
  let totalOvertimeHours = 0;

  for (const log of workLogs) {
    const dailyRate = Number(log.dailyRateInr) || 0;
    const otRate = Number(log.overtimeInr) || 0;
    const adv = Number(log.advanceInr) || 0;

    // Use persisted netDueInr (computed server-side from daily + OT - adv, or settled via WORKER_ACCEPT)
    // and fall back to calculateNetDue when netDueInr is absent
    const computedNet = calculateNetDue({
      dailyRateInr: dailyRate,
      overtimeInr: otRate,
      advanceInr: adv,
    });
    const claimedNet =
      log.netDueInr !== null && log.netDueInr !== undefined
        ? roundInr(log.netDueInr)
        : computedNet;

    totalBaseEarnings += dailyRate;
    totalOvertimeEarnings += otRate;
    totalWorkLogAdvances += adv;
    totalNetClaimed += claimedNet;
    totalHoursWorked += Number(log.hours) || 0;
    totalOvertimeHours += Number(log.overtimeHours) || 0;

    const status = (log.status || 'PENDING').toUpperCase();
    if (status === 'VERIFIED') {
      verifiedWages += claimedNet;
      verifiedCount++;
    } else if (status === 'UNCONTESTED') {
      uncontestedWages += claimedNet;
      uncontestedCount++;
    } else if (status === 'DISPUTED') {
      disputedClaimedWages += claimedNet;
      const proposed =
        log.disputedRate !== null && log.disputedRate !== undefined
          ? Number(log.disputedRate)
          : claimedNet;
      disputedProposedWages += proposed;
      disputedCount++;
    } else {
      pendingWages += claimedNet;
      pendingCount++;
    }
  }

  // Only count standalone advances NOT linked to an existing workLog to prevent double deduction
  let totalStandaloneAdvances = 0;
  for (const a of advances) {
    if (!a.workLogId) {
      totalStandaloneAdvances += Number(a.amountInr) || 0;
    }
  }
  const totalAdvances = totalWorkLogAdvances + totalStandaloneAdvances;

  let totalPaymentsReceived = 0;
  for (const p of payments) {
    totalPaymentsReceived += Number(p.amountInr) || 0;
  }

  const grossEarnings = totalNetClaimed + totalWorkLogAdvances;
  const confirmedWages = verifiedWages + uncontestedWages;
  const rawOutstanding = totalNetClaimed - totalStandaloneAdvances - totalPaymentsReceived;
  const totalOutstandingBalance = Math.max(0, rawOutstanding);
  const verifiedPayableBalance = Math.max(0, confirmedWages - totalStandaloneAdvances - totalPaymentsReceived);
  const disputedVariance = disputedClaimedWages - disputedProposedWages;
  const contractorAgreedBalance = Math.max(
    0,
    confirmedWages + pendingWages + disputedProposedWages - totalStandaloneAdvances - totalPaymentsReceived
  );

  return {
    grossEarnings: roundInr(grossEarnings),
    totalBaseEarnings: roundInr(totalBaseEarnings),
    totalOvertimeEarnings: roundInr(totalOvertimeEarnings),
    totalWorkLogAdvances: roundInr(totalWorkLogAdvances),
    totalStandaloneAdvances: roundInr(totalStandaloneAdvances),
    totalAdvances: roundInr(totalAdvances),
    totalPaymentsReceived: roundInr(totalPaymentsReceived),
    totalNetClaimed: roundInr(totalNetClaimed),
    totalOutstandingBalance: roundInr(totalOutstandingBalance),
    verifiedPayableBalance: roundInr(verifiedPayableBalance),
    contractorAgreedBalance: roundInr(contractorAgreedBalance),
    overpaidCredit: rawOutstanding < 0 ? roundInr(Math.abs(rawOutstanding)) : 0,
    verifiedWages: roundInr(verifiedWages),
    uncontestedWages: roundInr(uncontestedWages),
    confirmedWages: roundInr(confirmedWages),
    pendingWages: roundInr(pendingWages),
    disputedWages: roundInr(disputedClaimedWages),
    disputedClaimedWages: roundInr(disputedClaimedWages),
    disputedProposedWages: roundInr(disputedProposedWages),
    disputedVariance: roundInr(disputedVariance),
    counts: {
      total: workLogs.length,
      verified: verifiedCount,
      pending: pendingCount,
      disputed: disputedCount,
      uncontested: uncontestedCount,
    },
    totalHoursWorked: Math.round(totalHoursWorked * 10) / 10,
    totalOvertimeHours: Math.round(totalOvertimeHours * 10) / 10,
  };
}

/**
 * Groups work logs and payments by contractor with exact reconciled balances per contractor
 */
export function groupLogsByContractor(workLogs = [], payments = [], advances = []) {
  const groups = {};
  const ensureGroup = (key, id, name) => {
    if (!groups[key]) {
      groups[key] = {
        contractorId: id || null,
        contractorName: name || 'Contractor',
        logs: [],
        payments: [],
        advances: [],
      };
    }
    return groups[key];
  };

  for (const log of workLogs) {
    const key = log.contractorId || log.contractorName || 'unknown_contractor';
    const g = ensureGroup(key, log.contractorId, log.contractorName);
    g.logs.push(log);
  }

  for (const p of payments) {
    const key = p.contractorId || p.contractorName || 'unknown_contractor';
    if (groups[key]) {
      groups[key].payments.push(p);
    }
  }

  for (const a of advances) {
    if (!a.workLogId) {
      const key = a.contractorId || 'unknown_contractor';
      if (groups[key]) {
        groups[key].advances.push(a);
      }
    }
  }

  for (const key of Object.keys(groups)) {
    const g = groups[key];
    const summary = calculateLedgerSummary(g.logs, g.payments, g.advances);
    g.summary = summary;
    g.totalNetDue = summary.totalNetClaimed;
    g.verifiedAmount = summary.verifiedWages;
    g.uncontestedAmount = summary.uncontestedWages;
    g.pendingAmount = summary.pendingWages;
    g.disputedAmount = summary.disputedClaimedWages;
    g.disputedProposedAmount = summary.disputedProposedWages;
    g.paymentsReceived = summary.totalPaymentsReceived;
    g.outstandingBalance = summary.totalOutstandingBalance;
    g.verifiedPayableBalance = summary.verifiedPayableBalance;
  }

  return groups;
}

/**
 * Normalizes -0, null, NaN, and near-zero floating values to 0
 * @param {number} amount
 * @returns {number}
 */
export function normalizeZero(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || Object.is(num, -0) || Math.abs(num) < 0.005) {
    return 0;
  }
  return num;
}

/**
 * Formats a currency number into Indian Rupee format (e.g. ₹1,250)
 * @param {number} amount 
 * @returns {string}
 */
export function formatINR(amount) {
  const rounded = normalizeZero(Math.round(normalizeZero(amount)));
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rounded);
}

/**
 * Formats a currency deduction safely so zero never displays as -₹0
 * @param {number} amount
 * @returns {string}
 */
export function formatDeductionINR(amount) {
  const rounded = normalizeZero(Math.round(normalizeZero(amount)));
  if (rounded <= 0) {
    return formatINR(0);
  }
  return `-${formatINR(rounded)}`;
}

/**
 * Formats a currency number using ASCII 'Rs.' for built-in PDF Helvetica compatibility
 * @param {number} amount
 * @returns {string}
 */
export function formatINRPlain(amount) {
  const rounded = normalizeZero(Math.round(normalizeZero(amount)));
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(rounded);
  return `Rs. ${formatted}`;
}
