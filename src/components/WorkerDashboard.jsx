'use client';
import React from 'react';
import {
  Mic,
  BookOpenText,
  Inbox,
  Settings,
  ArrowRight,
  ShieldCheck,
  Clock,
  ShieldAlert,
  Receipt,
  CheckCircle2,
} from 'lucide-react';
import WageCard from './WageCard.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function WorkerDashboard({
  user = {},
  summary = {},
  workLogs = [],
  onNavigateTab,
  onNavigateWithFilter,
  onOpenUpiModal,
}) {
  const { t, formatCurrency, formatDeduction } = useTranslation();
  const isContractor = user.role === 'CONTRACTOR';

  const verifiedAmt = summary.verifiedWages ?? 0;
  const uncontestedAmt = summary.uncontestedWages ?? 0;
  const pendingAmt = summary.pendingWages ?? 0;
  const disputedClaimAmt = summary.disputedClaimedWages ?? summary.disputedWages ?? 0;
  const disputedProposedAmt = summary.disputedProposedWages ?? disputedClaimAmt;
  const deductedAmt =
    (summary.totalPaymentsReceived ?? 0) + (summary.totalStandaloneAdvances ?? 0);
  const outstandingAmt = summary.totalOutstandingBalance ?? 0;
  const verifiedPayableAmt =
    summary.verifiedPayableBalance ??
    Math.max(0, verifiedAmt + uncontestedAmt - deductedAmt);

  const openStatusTarget = (statusFilter) => {
    if (onNavigateWithFilter) {
      onNavigateWithFilter(isContractor ? 'contractor' : 'hisaab', statusFilter);
    } else {
      onNavigateTab?.(isContractor ? 'contractor' : 'hisaab');
    }
  };

  const pendingLogs = workLogs.filter((l) => l.status === 'PENDING');

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-5">
      {/* Fintech Balance Overview Card */}
      <section
        aria-label={isContractor ? t('dashboard.contractorLiability') : t('hisaab.outstandingCard')}
        className="bg-[#063B25] text-white rounded-2xl border border-[#075B35] border-t-4 border-t-[#F28C28] p-4 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <span className="inline-flex items-center text-[11px] font-semibold uppercase tracking-wider text-[#F28C28] bg-white/10 px-2.5 py-0.5 rounded-md border border-white/10">
              {isContractor ? t('dashboard.contractorRoleBadge') : t('dashboard.workerRoleBadge')}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white break-words pt-1">
              {t('dashboard.welcome', { name: user.name })}
            </h1>
            <p className="text-xs text-emerald-100/80 truncate">
              {user.trade || user.firmName || user.phone}
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between bg-white/5 sm:bg-transparent border border-white/10 sm:border-0 rounded-xl p-3 sm:p-0 shrink-0 gap-2">
            <div className="text-start sm:text-end">
              <span className="text-[11px] text-emerald-200 uppercase font-semibold tracking-wide block">
                {isContractor ? t('dashboard.contractorLiability') : t('hisaab.outstandingCard')}
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                {formatCurrency(outstandingAmt)}
              </span>
            </div>
            <div className="text-end">
              <span className="text-[11px] text-emerald-200/90 block">
                {isContractor ? t('dashboard.contractorVerifiedLiability') : t('dashboard.workerVerifiedPayable')}
              </span>
              <span className="text-sm font-bold text-emerald-300 tabular-nums">
                {formatCurrency(verifiedPayableAmt)}
              </span>
            </div>
          </div>
        </div>

        {/* Complete 5-Bucket Financial Breakdown (Zero Hidden / Unexplained Sums) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-4 border-t border-white/15 text-xs">
          <button
            type="button"
            onClick={() => openStatusTarget('VERIFIED')}
            className="bg-white/10 hover:bg-white/15 rounded-xl p-3 text-start transition-colors min-h-[68px] border border-white/10"
          >
            <span className="text-emerald-200 text-[11px] font-semibold flex items-center justify-between gap-1">
              <span className="truncate">{t('status.VERIFIED')}</span>
              <span className="tabular-nums">({summary.counts?.verified ?? 0})</span>
            </span>
            <span className="font-bold text-base sm:text-lg text-white block mt-1 tabular-nums">
              {formatCurrency(verifiedAmt)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openStatusTarget('UNCONTESTED')}
            className="bg-white/10 hover:bg-white/15 rounded-xl p-3 text-start transition-colors min-h-[68px] border border-white/10"
          >
            <span className="text-sky-200 text-[11px] font-semibold flex items-center justify-between gap-1">
              <span className="truncate">{t('hisaab.uncontestedLabel')}</span>
              <span className="tabular-nums">({summary.counts?.uncontested ?? 0})</span>
            </span>
            <span className="font-bold text-base sm:text-lg text-white block mt-1 tabular-nums">
              {formatCurrency(uncontestedAmt)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openStatusTarget('PENDING')}
            className="bg-white/10 hover:bg-white/15 rounded-xl p-3 text-start transition-colors min-h-[68px] border border-white/10"
          >
            <span className="text-amber-200 text-[11px] font-semibold flex items-center justify-between gap-1">
              <span className="truncate">{t('status.PENDING')}</span>
              <span className="tabular-nums">({summary.counts?.pending ?? 0})</span>
            </span>
            <span className="font-bold text-base sm:text-lg text-white block mt-1 tabular-nums">
              {formatCurrency(pendingAmt)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openStatusTarget('DISPUTED')}
            className="bg-white/10 hover:bg-white/15 rounded-xl p-3 text-start transition-colors min-h-[68px] border border-white/10"
          >
            <span className="text-rose-200 text-[11px] font-semibold flex items-center justify-between gap-1">
              <span className="truncate">{t('status.DISPUTED')}</span>
              <span className="tabular-nums">({summary.counts?.disputed ?? 0})</span>
            </span>
            <span className="font-bold text-base sm:text-lg text-white block mt-1 tabular-nums">
              {formatCurrency(disputedClaimAmt)}
            </span>
            {disputedProposedAmt !== disputedClaimAmt && (
              <span className="text-[10px] text-rose-100 block tabular-nums">
                {t('hisaab.contractorOffer')}: {formatCurrency(disputedProposedAmt)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => (!isContractor && onOpenUpiModal ? onOpenUpiModal() : openStatusTarget('ALL'))}
            className="col-span-2 sm:col-span-1 bg-white/10 hover:bg-white/15 rounded-xl p-3 text-start transition-colors min-h-[68px] border border-white/10"
          >
            <span className="text-emerald-200 text-[11px] font-semibold flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('hisaab.paymentsCard')}</span>
            </span>
            <span className="font-bold text-base sm:text-lg text-emerald-300 block mt-1 tabular-nums">
              {formatDeduction(deductedAmt)}
            </span>
          </button>
        </div>

        <p className="text-[11px] text-emerald-100/90 bg-black/20 rounded-xl px-3 py-2 border border-white/10 leading-relaxed tabular-nums">
          {t('dashboard.reconciliationNote', {
            verified: formatCurrency(verifiedAmt),
            uncontested: formatCurrency(uncontestedAmt),
            pending: formatCurrency(pendingAmt),
            disputed: formatCurrency(disputedClaimAmt),
            deducted: formatCurrency(deductedAmt),
            total: formatCurrency(outstandingAmt),
          })}
        </p>
      </section>

      {/* Primary Action Strip */}
      <section aria-label={t('dashboard.quickActionsAria')} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {!isContractor ? (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('bolo')}
              className="bg-[#075B35] hover:bg-[#063B25] text-white border border-[#075B35] rounded-xl p-4 text-start shadow-sm flex items-center justify-between gap-2 transition-colors min-h-[68px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="font-bold text-sm leading-snug">{t('dashboard.quickBolo')}</span>
              </div>
              <ArrowRight className="w-4 h-4 text-emerald-200 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => openStatusTarget('ALL')}
              className="bg-white hover:bg-[#f1f8f4] border border-stone-200 rounded-xl p-4 text-start shadow-sm flex items-center justify-between gap-2 transition-colors min-h-[68px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#fff8ef] border border-[#fed7a8] text-[#b45512] flex items-center justify-center shrink-0">
                  <BookOpenText className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="font-bold text-sm text-[#18181B] leading-snug">{t('dashboard.quickHisaab')}</span>
              </div>
              <ArrowRight className="w-4 h-4 text-[#52525B] shrink-0 rtl:rotate-180" aria-hidden="true" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onNavigateTab('contractor')}
            className="md:col-span-2 xl:col-span-2 bg-[#075B35] hover:bg-[#063B25] text-white border border-[#075B35] rounded-xl p-4 text-start shadow-sm flex items-center justify-between gap-2 transition-colors min-h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                <Inbox className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-sm block leading-snug">{t('dashboard.quickInbox')}</span>
                <span className="text-xs text-amber-200 font-semibold tabular-nums">
                  {pendingLogs.length} {t('dashboard.contractorPendingReview')}
                </span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-200 shrink-0 rtl:rotate-180" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateTab('settings')}
          className="bg-white hover:bg-stone-50 border border-stone-200 rounded-xl p-4 text-start shadow-sm flex items-center justify-between gap-2 transition-colors min-h-[68px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" aria-hidden="true" />
            </div>
            <span className="font-bold text-sm text-[#18181B] leading-snug">{t('dashboard.quickSettings')}</span>
          </div>
          <ArrowRight className="w-4 h-4 text-[#52525B] shrink-0 rtl:rotate-180" aria-hidden="true" />
        </button>
      </section>

      {/* Contractor Pending Verification Inbox Preview */}
      {isContractor && pendingLogs.length > 0 && (
        <section aria-label={t('contractor.pendingTab')} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#F28C28]" aria-hidden="true" />
              <span>{t('contractor.pendingTab')} ({pendingLogs.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('contractor')}
              className="text-xs font-semibold text-[#075B35] hover:underline flex items-center gap-1 min-h-[36px]"
            >
              <span>{t('dashboard.openInboxAction')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {pendingLogs.slice(0, 2).map((log) => (
              <WageCard key={log.id} log={log} isContractorView={true} />
            ))}
          </div>
        </section>
      )}

      {/* Recent Wage Slips */}
      <section aria-label={t('dashboard.recentActivity')} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
            {isContractor ? (
              <ShieldAlert className="w-4 h-4 text-[#075B35]" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#075B35]" aria-hidden="true" />
            )}
            <span>{t('dashboard.recentActivity')}</span>
          </h2>

          {workLogs.length > 0 && (
            <button
              type="button"
              onClick={() => openStatusTarget('ALL')}
              className="text-xs font-semibold text-[#075B35] hover:underline flex items-center gap-1 min-h-[36px]"
            >
              <span>{isContractor ? t('dashboard.openInboxAction') : t('dashboard.viewAllSlips')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          )}
        </div>

        {workLogs.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
            <p className="text-xs font-medium text-[#52525B]">{t('dashboard.noSlipsYet')}</p>
            {!isContractor && (
              <button
                type="button"
                onClick={() => onNavigateTab('bolo')}
                className="inline-flex items-center gap-2 bg-[#075B35] hover:bg-[#063B25] text-white text-xs font-semibold px-4 py-2.5 rounded-xl min-h-[44px]"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>{t('dashboard.quickBolo')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {workLogs.slice(0, 4).map((log) => (
              <WageCard key={log.id} log={log} isContractorView={isContractor} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
