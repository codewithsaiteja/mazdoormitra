'use client';
import React, { useState, useEffect } from 'react';
import { CheckCircle2, Clock, History, Building2, Plus, MapPin, AlertTriangle } from 'lucide-react';
import WageCard from './WageCard.jsx';
import BackButton from './BackButton.jsx';
import ContractorDisputeModal from './ContractorDisputeModal.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function ContractorInbox({
  user = {},
  workLogs = [],
  initialTab = 'PENDING',
  onRefresh,
  onBack,
}) {
  const { t } = useTranslation();
  const [selectedDisputeLog, setSelectedDisputeLog] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab || 'PENDING');
  const [feedbackToast, setFeedbackToast] = useState(null);
  const [worksites, setWorksites] = useState([]);
  const [worksiteError, setWorksiteError] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    fetch('/api/worksites')
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((j) => {
        if (!active) return;
        if (j.success) {
          setWorksites(j.data || []);
          setWorksiteError('');
        } else {
          setWorksiteError(j.error || t('errors.worksiteLoadFailed'));
        }
      })
      .catch(() => {
        if (active) setWorksiteError(t('errors.worksiteLoadFailed'));
      });
    return () => {
      active = false;
    };
  }, [t]);

  const pendingLogs = workLogs.filter((l) => l.status === 'PENDING');
  const historyLogs = workLogs.filter((l) => l.status !== 'PENDING');

  const showFeedback = (msg) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 4500);
  };

  const broadcastUpdate = (slipId) => {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('mazdoormitra_sync');
      ch.postMessage({ type: 'SLIP_UPDATED', slipId });
      ch.close();
    }
  };

  const handleConfirmSlip = async (log) => {
    setIsVerifying(true);
    try {
      const res = await fetch(`/api/worklogs/${log.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONFIRM',
          reason: t('contractor.confirmBtn'),
        }),
      });
      const json = await res.json();
      if (json.success) {
        showFeedback(`${log.slipId} -> ${t('status.VERIFIED')}`);
        broadcastUpdate(log.slipId);
        onRefresh?.();
      } else {
        showFeedback(json.error || t('common.networkError'));
      }
    } catch (e) {
      showFeedback(t('common.networkError'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSubmitDispute = async ({ workLogId, slipId, reason, adjustedNetDue }) => {
    setIsVerifying(true);
    try {
      const res = await fetch(`/api/worklogs/${workLogId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DISPUTE',
          reason,
          adjustedNetDue,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSelectedDisputeLog(null);
        showFeedback(`${slipId} -> ${t('status.DISPUTED')}`);
        broadcastUpdate(slipId);
        onRefresh?.();
      } else {
        showFeedback(json.error || t('common.networkError'));
      }
    } catch (e) {
      showFeedback(t('common.networkError'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAddWorksite = async (e) => {
    e.preventDefault();
    if (!siteName.trim()) {
      showFeedback(t('contractor.validationWorksiteRequired'));
      return;
    }
    try {
      const res = await fetch('/api/worksites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: siteName.trim(), location: siteLocation.trim() }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setWorksites((prev) => [json.data, ...prev]);
        setSiteName('');
        setSiteLocation('');
        showFeedback(t('contractor.worksiteAdded'));
      } else {
        showFeedback(json.error || t('common.networkError'));
      }
    } catch (e) {
      showFeedback(t('common.networkError'));
    }
  };

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {onBack && (
        <div>
          <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
        </div>
      )}
      {worksiteError && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-900 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{worksiteError}</span>
        </div>
      )}
      {/* Contractor Header */}
      <div className="bg-[#063B25] text-white rounded-2xl border border-[#075B35] border-t-4 border-t-[#F28C28] p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-200 shrink-0">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#F28C28] block">
                {t('contractor.inboxTitle')}
              </span>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                {user.name} {user.firmName ? `— ${user.firmName}` : ''}
              </h1>
              <p className="text-xs text-emerald-100/85 truncate">{t('contractor.inboxSubtitle')}</p>
            </div>
          </div>

          <div className="text-end shrink-0">
            <span className="text-2xl font-extrabold text-[#F28C28] block tabular-nums">{pendingLogs.length}</span>
            <span className="text-[10px] text-emerald-100 uppercase font-semibold">{t('status.PENDING')}</span>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/15 text-xs text-emerald-100/90">
          {t('contractor.sharedRecordNote')}
        </div>
      </div>

      {feedbackToast && (
        <div role="status" className="bg-[#075B35] text-white p-3 rounded-xl shadow-sm flex items-center gap-2 text-xs border border-emerald-600">
          <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
          <span className="font-semibold flex-1">{feedbackToast}</span>
        </div>
      )}

      {/* Worksites Management */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-3 shadow-sm">
        <h2 className="text-xs font-bold text-[#18181B] uppercase tracking-wider flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[#075B35]" aria-hidden="true" />
          <span>{t('contractor.worksitesTitle')} ({worksites.length})</span>
        </h2>
        <form onSubmit={handleAddWorksite} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            placeholder={t('contractor.worksiteNamePlaceholder')}
            aria-label={t('contractor.worksiteNamePlaceholder')}
            className="sm:col-span-2 min-h-[44px] text-xs px-3 py-2 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
          />
          <input
            type="text"
            value={siteLocation}
            onChange={(e) => setSiteLocation(e.target.value)}
            placeholder={t('contractor.worksiteLocPlaceholder')}
            aria-label={t('contractor.worksiteLocPlaceholder')}
            className="min-h-[44px] text-xs px-3 py-2 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
          />
          <button
            type="submit"
            className="min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{t('contractor.addWorksite')}</span>
          </button>
        </form>
        {worksites.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {worksites.map((w) => (
              <span
                key={w.id}
                className="text-[11px] bg-[#f1f8f4] text-[#075B35] border border-[#badcc8] px-2.5 py-1 rounded-md font-semibold"
              >
                {w.name}{w.location ? ` (${w.location})` : ''}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('PENDING')}
          className={`flex-1 min-h-[44px] py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            activeTab === 'PENDING'
              ? 'bg-amber-50 text-amber-950 border border-amber-300 shadow-sm'
              : 'text-[#52525B] hover:bg-stone-100'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
          <span>{t('contractor.pendingTab')} ({pendingLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ALL_HISTORY')}
          className={`flex-1 min-h-[44px] py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            activeTab === 'ALL_HISTORY'
              ? 'bg-[#075B35] text-white shadow-sm'
              : 'text-[#52525B] hover:bg-stone-100'
          }`}
        >
          <History className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('contractor.historyTab')} ({historyLogs.length})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {activeTab === 'PENDING' && (
          <>
            {pendingLogs.length === 0 ? (
              <div className="lg:col-span-2 bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[#075B35] mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#52525B]">{t('contractor.emptyPending')}</p>
              </div>
            ) : (
              pendingLogs.map((log) => (
                <WageCard
                  key={log.id}
                  log={log}
                  isContractorView={true}
                  onVerify={handleConfirmSlip}
                  onDispute={setSelectedDisputeLog}
                />
              ))
            )}
          </>
        )}

        {activeTab === 'ALL_HISTORY' && (
          <>
            {historyLogs.length === 0 ? (
              <div className="lg:col-span-2 bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-2">
                <History className="w-9 h-9 text-stone-400 mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#52525B]">{t('contractor.emptyHistory')}</p>
              </div>
            ) : (
              historyLogs.map((log) => (
                <WageCard
                  key={log.id}
                  log={log}
                  isContractorView={true}
                  onVerify={handleConfirmSlip}
                  onDispute={setSelectedDisputeLog}
                />
              ))
            )}
          </>
        )}
      </div>

      <ContractorDisputeModal
        log={selectedDisputeLog}
        isOpen={Boolean(selectedDisputeLog)}
        onClose={() => setSelectedDisputeLog(null)}
        onSubmitDispute={handleSubmitDispute}
        isSubmitting={isVerifying}
      />
    </div>
  );
}
