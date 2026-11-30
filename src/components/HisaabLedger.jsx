'use client';
import React, { useState, useMemo, useEffect } from 'react';
import {
  FileDown,
  Filter,
  Clock,
  ShieldCheck,
  ShieldAlert,
  QrCode,
  Calendar,
  Layers,
  Receipt,
  TrendingUp,
  Search,
  AlertTriangle,
} from 'lucide-react';
import WageCard from './WageCard.jsx';
import BackButton from './BackButton.jsx';
import { calculateLedgerSummary } from '@/services/wageCalculator.js';
import { generateDisputeProofPDF } from '@/services/pdfGenerator.js';
import { getLocalTodayDate } from '@/services/entityExtractor.js';
import offlineSyncService from '@/services/offlineSync.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function HisaabLedger({
  workLogs = [],
  payments = [],
  advances = [],
  summary = {},
  contractorGroups = {},
  worker = {},
  initialStatusFilter = 'ALL',
  onOpenUpiModal,
  onRefresh,
  onBack,
}) {
  const { t, language, formatCurrency, formatDeduction, formatDate } = useTranslation();
  const [filterDate, setFilterDate] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('mm_hisaab_filters') || '{}');
        return saved.filterDate || 'ALL';
      } catch (e) {}
    }
    return 'ALL';
  });
  const [filterStatus, setFilterStatus] = useState(() => {
    if (initialStatusFilter && initialStatusFilter !== 'ALL') return initialStatusFilter;
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('mm_hisaab_filters') || '{}');
        return saved.filterStatus || initialStatusFilter || 'ALL';
      } catch (e) {}
    }
    return 'ALL';
  });
  const [filterContractor, setFilterContractor] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('mm_hisaab_filters') || '{}');
        return saved.filterContractor || 'ALL';
      } catch (e) {}
    }
    return 'ALL';
  });
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('mm_hisaab_filters') || '{}');
        return saved.searchQuery || '';
      } catch (e) {}
    }
    return '';
  });
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [offlineQueuedLogs, setOfflineQueuedLogs] = useState([]);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(
          'mm_hisaab_filters',
          JSON.stringify({ filterDate, filterStatus, filterContractor, searchQuery })
        );
      } catch (e) {}
    }
  }, [filterDate, filterStatus, filterContractor, searchQuery]);

  useEffect(() => {
    const loadOffline = () => {
      offlineSyncService.getQueuedRecords().then((items) => {
        setOfflineQueuedLogs(
          items.map((item) => ({
            ...item,
            isOfflineQueued: true,
            status: 'PENDING',
          }))
        );
      });
    };
    loadOffline();
    const unsub = offlineSyncService.subscribe(loadOffline);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (initialStatusFilter) {
      setFilterStatus(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  const uniqueContractors = useMemo(() => {
    const map = new Map();
    for (const log of workLogs) {
      if (log.contractorId && !map.has(log.contractorId)) {
        map.set(log.contractorId, log.contractorName || log.contractorId);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workLogs]);

  const filteredLogs = useMemo(() => {
    const todayStr = getLocalTodayDate();
    const q = searchQuery.trim().toLowerCase();
    return workLogs.filter((log) => {
      if (filterStatus !== 'ALL' && (log.status || '').toUpperCase() !== filterStatus) return false;
      if (filterContractor !== 'ALL' && log.contractorId !== filterContractor) return false;
      if (filterDate === 'today') {
        if (log.date !== todayStr) return false;
      } else if (filterDate === 'week') {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        const weekAgoStr = new Date(weekAgo.getTime() - weekAgo.getTimezoneOffset() * 60000).toISOString().split('T')[0];
        if ((log.date || '') < weekAgoStr) return false;
      } else if (filterDate === 'month') {
        const monthAgo = new Date();
        monthAgo.setDate(monthAgo.getDate() - 30);
        const monthAgoStr = new Date(monthAgo.getTime() - monthAgo.getTimezoneOffset() * 60000).toISOString().split('T')[0];
        if ((log.date || '') < monthAgoStr) return false;
      }
      if (q) {
        const haystack = `${log.slipId || ''} ${log.contractorName || ''} ${log.site || ''} ${log.transcript || ''} ${log.date || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [workLogs, filterStatus, filterContractor, filterDate, searchQuery]);

  const filteredPayments = useMemo(() => {
    if (filterContractor === 'ALL') return payments;
    return payments.filter((p) => p.contractorId === filterContractor);
  }, [payments, filterContractor]);

  const activeSummary = useMemo(() => {
    if (filterContractor === 'ALL') return summary;
    const contractorLogs = workLogs.filter((l) => l.contractorId === filterContractor);
    const contractorAdvances = advances.filter((a) => !a.workLogId && a.contractorId === filterContractor);
    return calculateLedgerSummary(contractorLogs, filteredPayments, contractorAdvances);
  }, [filterContractor, summary, workLogs, filteredPayments, advances]);

  const selectedContractorName =
    filterContractor !== 'ALL'
      ? uniqueContractors.find((c) => c.id === filterContractor)?.name || t('common.contractor')
      : t('hisaab.allContractors');

  const handleDownloadPDF = () => {
    setIsExportingPdf(true);
    try {
      const exportSummary = calculateLedgerSummary(
        filteredLogs,
        filteredPayments,
        advances.filter((a) => !a.workLogId && (filterContractor === 'ALL' || a.contractorId === filterContractor))
      );

      generateDisputeProofPDF({
        worker,
        contractor: selectedContractorName,
        workLogs: filteredLogs,
        payments: filteredPayments,
        summary: exportSummary,
        lang: language,
      });
    } catch (e) {
      console.error('PDF export error:', e);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleWorkerResponse = async (logId, action, reason = '') => {
    setActionError('');
    try {
      const res = await fetch(`/api/worklogs/${logId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        onRefresh?.();
      } else {
        setActionError(json.error || t('errors.actionFailed'));
      }
    } catch (e) {
      setActionError(t('common.networkError'));
    }
  };

  const activeVerifiedAmt = activeSummary.verifiedWages ?? 0;
  const activeUncontestedAmt = activeSummary.uncontestedWages ?? 0;
  const activePendingAmt = activeSummary.pendingWages ?? 0;
  const activeDisputedClaimAmt = activeSummary.disputedClaimedWages ?? activeSummary.disputedWages ?? 0;
  const activeDisputedProposedAmt = activeSummary.disputedProposedWages ?? activeDisputedClaimAmt;
  const activeDeductedAmt =
    (activeSummary.totalPaymentsReceived ?? 0) + (activeSummary.totalStandaloneAdvances ?? 0);
  const activeOutstandingAmt = activeSummary.totalOutstandingBalance ?? 0;
  const activeVerifiedPayableAmt =
    activeSummary.verifiedPayableBalance ?? Math.max(0, activeVerifiedAmt + activeUncontestedAmt - activeDeductedAmt);

  const totalClaimedForChart = Math.max(
    1,
    activeVerifiedAmt + activeUncontestedAmt + activePendingAmt + activeDisputedClaimAmt
  );
  const pctVerified = Math.round((activeVerifiedAmt / totalClaimedForChart) * 100);
  const pctUncontested = Math.round((activeUncontestedAmt / totalClaimedForChart) * 100);
  const pctPending = Math.round((activePendingAmt / totalClaimedForChart) * 100);
  const pctDisputed = Math.max(0, 100 - pctVerified - pctUncontested - pctPending);

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {onBack && (
        <div>
          <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
        </div>
      )}
      {actionError && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-900 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-[#18181B] leading-tight">{t('hisaab.title')}</h1>
          <p className="text-xs text-[#52525B]">{t('hisaab.subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={isExportingPdf || filteredLogs.length === 0}
          className="min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white text-xs font-semibold py-2.5 px-4 rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50"
        >
          <FileDown className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
          <span>{isExportingPdf ? t('hisaab.exportingPdf') : t('hisaab.downloadPdf')}</span>
        </button>
      </div>

      {/* Fintech Balance Summary & Visual Wage Distribution */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="sm:col-span-2 lg:col-span-4 bg-[#063B25] text-white rounded-2xl border border-[#075B35] border-t-4 border-t-[#F28C28] p-4 sm:p-5 shadow-sm space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-emerald-200 uppercase tracking-wider block">
                {t('hisaab.outstandingCard')} ({selectedContractorName})
              </span>
              <span className="text-3xl font-extrabold tracking-tight text-white block mt-0.5 tabular-nums">
                {formatCurrency(activeOutstandingAmt)}
              </span>
              <span className="text-xs text-emerald-200 font-medium block mt-1 tabular-nums">
                {t('hisaab.verifiedPayable')}: <strong className="text-emerald-300">{formatCurrency(activeVerifiedPayableAmt)}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                const targetGroup =
                  filterContractor !== 'ALL'
                    ? contractorGroups[filterContractor]
                    : Object.values(contractorGroups)[0];
                if (!targetGroup) return;
                onOpenUpiModal?.({
                  contractorId: targetGroup.contractorId,
                  contractorName: targetGroup.contractorName,
                  amount: activeOutstandingAmt,
                  slipCount: filteredLogs.length,
                });
              }}
              disabled={Object.keys(contractorGroups).length === 0}
              className="min-h-[44px] bg-[#F28C28] hover:bg-[#d97214] text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-40 shrink-0"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              <span>{t('hisaab.upiBillBtn')}</span>
            </button>
          </div>

          {/* Stacked Verification Status Bar */}
          {activeSummary.totalNetClaimed > 0 && (
            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full overflow-hidden bg-white/10 flex" aria-hidden="true">
                {pctVerified > 0 && <div style={{ width: `${pctVerified}%` }} className="bg-emerald-400" />}
                {pctUncontested > 0 && <div style={{ width: `${pctUncontested}%` }} className="bg-sky-400" />}
                {pctPending > 0 && <div style={{ width: `${pctPending}%` }} className="bg-[#F28C28]" />}
                {pctDisputed > 0 && <div style={{ width: `${pctDisputed}%` }} className="bg-rose-400" />}
              </div>
              <p className="text-[11px] text-emerald-100/90 leading-relaxed tabular-nums">
                {t('dashboard.reconciliationNote', {
                  verified: formatCurrency(activeVerifiedAmt),
                  uncontested: formatCurrency(activeUncontestedAmt),
                  pending: formatCurrency(activePendingAmt),
                  disputed: formatCurrency(activeDisputedClaimAmt),
                  deducted: formatCurrency(activeDeductedAmt),
                  total: formatCurrency(activeOutstandingAmt),
                })}
              </p>
            </div>
          )}
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[#075B35] text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              {t('hisaab.verifiedWages')}
            </span>
            <span className="tabular-nums">{activeSummary.counts?.verified ?? 0}</span>
          </div>
          <p className="text-xl font-extrabold text-[#18181B] tabular-nums">
            {formatCurrency(activeVerifiedAmt)}
          </p>
          {activeUncontestedAmt > 0 && (
            <span className="text-[11px] text-blue-700 font-semibold block mt-0.5 tabular-nums">
              +{t('hisaab.uncontestedLabel')}: {formatCurrency(activeUncontestedAmt)}
            </span>
          )}
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[#b45512] text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4" aria-hidden="true" />
              {t('hisaab.pendingWages')}
            </span>
            <span className="tabular-nums">{activeSummary.counts?.pending ?? 0}</span>
          </div>
          <p className="text-xl font-extrabold text-[#18181B] tabular-nums">
            {formatCurrency(activePendingAmt)}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-rose-700 text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              {t('hisaab.disputedWages')}
            </span>
            <span className="tabular-nums">{activeSummary.counts?.disputed ?? 0}</span>
          </div>
          <p className="text-xl font-extrabold text-[#18181B] tabular-nums">
            {formatCurrency(activeDisputedClaimAmt)}
          </p>
          {activeDisputedProposedAmt !== activeDisputedClaimAmt && (
            <span className="text-[11px] text-rose-700 font-semibold block mt-0.5 tabular-nums">
              {t('hisaab.contractorOffer')}: {formatCurrency(activeDisputedProposedAmt)}
            </span>
          )}
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#52525B] font-semibold flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#075B35]" aria-hidden="true" />
              {t('hisaab.grossEarnings')}
            </span>
            <span className="font-bold text-[#18181B] tabular-nums">{formatCurrency(activeSummary.grossEarnings ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-100">
            <span className="text-rose-700 font-semibold">{t('hisaab.advancesCard')}</span>
            <span className="font-bold text-rose-800 tabular-nums">{formatDeduction(activeSummary.totalAdvances ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-100">
            <span className="text-blue-700 font-semibold">{t('hisaab.paymentsCard')}</span>
            <span className="font-bold text-blue-800 tabular-nums">{formatDeduction(activeSummary.totalPaymentsReceived ?? 0)}</span>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-3.5 rounded-xl border border-stone-200 space-y-3 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-[#52525B] absolute start-3 top-3" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('hisaab.searchPlaceholder')}
            aria-label={t('hisaab.searchPlaceholder')}
            className="w-full min-h-[42px] ps-9 pe-3 py-2 text-xs sm:text-sm rounded-xl border border-stone-200 bg-[#FAFAF7] focus:bg-white text-[#18181B]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="text-[#52525B] font-semibold text-xs shrink-0 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" aria-hidden="true" /> {t('hisaab.filterLabel')}:
          </span>
          {['ALL', 'VERIFIED', 'PENDING', 'DISPUTED', 'UNCONTESTED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                filterStatus === st
                  ? 'bg-[#075B35] text-white'
                  : 'bg-stone-100 text-[#18181B] hover:bg-stone-200'
              }`}
            >
              {st === 'ALL' ? t('common.all') : t(`status.${st}`)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-stone-100">
          <select
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            aria-label={t('hisaab.allDates')}
            className="min-h-[42px] p-2.5 bg-[#FAFAF7] rounded-xl border border-stone-200 font-semibold text-[#18181B]"
          >
            <option value="ALL">{t('hisaab.allDates')}</option>
            <option value="today">{t('common.today')}</option>
            <option value="week">{t('common.thisWeek')}</option>
            <option value="month">{t('common.thisMonth')}</option>
          </select>

          <select
            value={filterContractor}
            onChange={(e) => setFilterContractor(e.target.value)}
            aria-label={t('hisaab.allContractors')}
            className="min-h-[42px] p-2.5 bg-[#FAFAF7] rounded-xl border border-stone-200 font-semibold text-[#18181B]"
          >
            <option value="ALL">{t('hisaab.allContractors')}</option>
            {uniqueContractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Contractor Breakdown */}
      {Object.keys(contractorGroups).length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-bold text-[#52525B] uppercase tracking-wider px-1">
            {t('hisaab.contractorBreakdown')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(contractorGroups).map((group) => (
              <button
                type="button"
                key={group.contractorId || group.contractorName}
                onClick={() =>
                  setFilterContractor((cur) => (cur === group.contractorId ? 'ALL' : group.contractorId || 'ALL'))
                }
                className={`p-3.5 rounded-xl border text-start cursor-pointer shadow-sm flex items-center justify-between text-xs transition-colors min-h-[60px] ${
                  filterContractor === group.contractorId
                    ? 'bg-[#f1f8f4] border-[#075B35] ring-1 ring-[#075B35]'
                    : 'bg-white border-stone-200 hover:border-[#075B35]/50'
                }`}
              >
                <div className="min-w-0">
                  <h3 className="font-bold text-[#18181B] truncate">{group.contractorName}</h3>
                  <p className="text-[#52525B] text-[11px]">{t('hisaab.slipCount', { count: group.logs.length })}</p>
                </div>
                <span className="font-extrabold text-[#075B35] text-sm shrink-0 tabular-nums">
                  {formatCurrency(group.outstandingBalance ?? group.totalNetDue)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Payments History */}
      {filteredPayments.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-2.5 shadow-sm">
          <h2 className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <span>{t('hisaab.paymentsHistory')} ({filteredPayments.length})</span>
          </h2>
          <div className="divide-y divide-stone-100">
            {filteredPayments.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#18181B] truncate">{p.contractorName} ({p.method})</p>
                  <p className="text-[11px] text-[#52525B] truncate">{formatDate(p.date)} • {p.reference || '-'}</p>
                </div>
                <span className="font-bold text-[#075B35] text-sm shrink-0 tabular-nums">+{formatCurrency(p.amountInr)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Work Slip List */}
      <div className="space-y-3 pt-1">
        <h2 className="text-sm font-bold text-[#18181B] flex items-center gap-1.5 px-1">
          <Layers className="w-4 h-4 text-[#075B35]" aria-hidden="true" />
          <span>{t('hisaab.slipListTitle')} ({filteredLogs.length})</span>
        </h2>

        {offlineQueuedLogs.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {offlineQueuedLogs.map((qlog) => (
              <WageCard
                key={qlog.clientQueueId || qlog.slipId}
                log={qlog}
                isContractorView={false}
              />
            ))}
          </div>
        )}

        {filteredLogs.length === 0 && offlineQueuedLogs.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-2">
            <Calendar className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
            <p className="font-bold text-[#18181B] text-sm">{t('hisaab.emptyTitle')}</p>
            <p className="text-xs text-[#52525B]">{t('hisaab.emptyDesc')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredLogs.map((log) => (
              <WageCard
                key={log.id || log.slipId}
                log={log}
                isContractorView={false}
                onWorkerResponse={handleWorkerResponse}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
