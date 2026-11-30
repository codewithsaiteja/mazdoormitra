'use client';
import React, { useState } from 'react';
import {
  MessageSquareText,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Volume2,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import ContractorDisputeModal from './ContractorDisputeModal.jsx';
import BackButton from './BackButton.jsx';
import speechProvider from '@/services/speech/speechProvider.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function ContractorDemoView({
  user = {},
  workLogs = [],
  contractors = [],
  onRefresh,
  onSpokenVerifiedAlert,
  onBack,
}) {
  const { t, language, formatCurrency, formatDate } = useTranslation();
  const [selectedDisputeLog, setSelectedDisputeLog] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const formatSlipSms = (log) => {
    const workerShort = (log.workerName || user.name || t('common.worker')).split(' ')[0];
    return t('contractorView.slipSmsTemplate', {
      worker: workerShort,
      hours: log.hours ?? 8,
      ot: log.overtimeHours ?? 0,
      wage: formatCurrency(log.dailyRateInr ?? 0),
      adv: formatCurrency(log.advanceInr ?? 0),
      net: formatCurrency(log.netDueInr ?? 0),
    });
  };

  const handleConfirmOne = async (log) => {
    setErrorMsg('');
    setBusyId(log.id);
    try {
      const res = await fetch('/api/demo/contractor-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workLogId: log.id, action: 'CONFIRM' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || t('common.networkError'));
        return;
      }
      const alertText = t('dashboard.verifiedSpokenAlert', {
        contractor: String(log.contractorName || t('common.contractor')).split(' ')[0],
        amount: log.netDueInr ?? 0,
      });
      if (onSpokenVerifiedAlert) {
        onSpokenVerifiedAlert(alertText, log);
      } else {
        setFeedback(alertText);
      }
      onRefresh?.();
    } catch (e) {
      setErrorMsg(t('common.networkError'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDisputeTwo = async ({ workLogId, reason, adjustedNetDue }) => {
    setErrorMsg('');
    setBusyId(workLogId);
    try {
      const res = await fetch('/api/demo/contractor-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workLogId,
          action: 'DISPUTE',
          reason,
          adjustedNetDue,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || t('common.networkError'));
        return;
      }
      setSelectedDisputeLog(null);
      setFeedback(json.spokenAlert || t('status.DISPUTED'));
      if (json.spokenAlert) speechProvider.speak(json.spokenAlert, language);
      onRefresh?.();
    } catch (e) {
      setErrorMsg(t('common.networkError'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulateNoReply = async (log) => {
    setErrorMsg('');
    setBusyId(log.id);
    try {
      const res = await fetch(`/api/worklogs/${log.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'AUTO_UNCONTESTED', simulateNoReply: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || t('common.networkError'));
        return;
      }
      setFeedback(`${log.slipId}: ${t('status.UNCONTESTED')}`);
      onRefresh?.();
    } catch (e) {
      setErrorMsg(t('common.networkError'));
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = workLogs.filter((l) => l.status === 'PENDING').length;

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {onBack && (
        <div>
          <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
        </div>
      )}
      <div className="bg-[#063B25] text-white rounded-2xl border border-[#075B35] border-t-4 border-t-[#F28C28] p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-200 shrink-0">
              <MessageSquareText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#F28C28] block">
                {t('contractorView.badge')}
              </span>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
                {t('contractorView.title')}
              </h1>
              <p className="text-xs text-emerald-100/85">{t('contractorView.subtitle')}</p>
            </div>
          </div>

          <div className="text-end shrink-0">
            <span className="text-2xl font-extrabold text-[#F28C28] block tabular-nums">{pendingCount}</span>
            <span className="text-[10px] text-emerald-100 uppercase font-semibold">{t('status.PENDING')}</span>
          </div>
        </div>
      </div>

      {feedback && (
        <div role="status" className="bg-[#075B35] text-white p-3.5 rounded-xl shadow-sm flex items-center gap-2 text-xs border border-emerald-600">
          <Volume2 className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
          <span className="font-semibold flex-1">{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-900 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {workLogs.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-2">
          <MessageSquareText className="w-10 h-10 text-stone-400 mx-auto" aria-hidden="true" />
          <p className="text-xs font-semibold text-[#52525B]">{t('contractorView.empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {workLogs.map((log) => {
            const st = (log.status || 'PENDING').toUpperCase();
            const smsBody = formatSlipSms(log);
            const contractorObj = contractors.find((c) => c.id === log.contractorId);
            const phoneDigits = (contractorObj?.phone || '').replace(/[^\d]/g, '');
            const waHref = phoneDigits
              ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(smsBody)}`
              : `https://wa.me/?text=${encodeURIComponent(smsBody)}`;

            return (
              <div
                key={log.id}
                className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="px-4 py-2.5 bg-[#063B25] text-white flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold block truncate">
                      {log.contractorName} • {t('bolo.whatsappSmsChannel')}
                    </span>
                    <span className="text-[11px] text-emerald-200">
                      {log.slipId} • {formatDate(log.date)}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                      st === 'VERIFIED'
                        ? 'bg-emerald-100 text-[#063B25]'
                        : st === 'UNCONTESTED'
                          ? 'bg-blue-100 text-blue-900'
                          : st === 'DISPUTED'
                            ? 'bg-rose-100 text-rose-900'
                            : 'bg-amber-100 text-amber-950'
                    }`}
                  >
                    {t(`status.${st}`)}
                  </span>
                </div>

                <div className="p-3.5 bg-[#FAFAF7] space-y-3 flex-1 flex flex-col justify-between">
                  <div className="bg-white rounded-xl p-3 shadow-sm border border-stone-200 space-y-2">
                    <p className="text-xs sm:text-sm font-medium text-[#18181B] leading-relaxed">
                      &ldquo;{smsBody}&rdquo;
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-[#52525B] pt-1.5 border-t border-stone-100">
                      <span className="truncate">{log.site} • {log.hours}h</span>
                      <span className="font-bold text-[#075B35] text-sm tabular-nums shrink-0">
                        {formatCurrency(log.netDueInr)}
                      </span>
                    </div>
                  </div>

                  {st === 'PENDING' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId === log.id}
                          onClick={() => handleConfirmOne(log)}
                          className="min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-xs px-3 py-2 rounded-lg shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>1 — {t('contractorView.tapConfirm')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === log.id}
                          onClick={() => setSelectedDisputeLog(log)}
                          className="min-h-[44px] bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold text-xs px-3 py-2 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                          <span>2 — {t('contractorView.tapEdit')}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === log.id}
                          onClick={() => handleSimulateNoReply(log)}
                          className="flex-1 min-h-[40px] bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-semibold text-[11px] px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          <span>{t('hisaab.simulate24hBtn')}</span>
                        </button>

                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] bg-white hover:bg-stone-50 text-[#075B35] border border-[#badcc8] font-semibold text-[11px] px-3 py-1.5 rounded-lg flex items-center justify-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('contractorView.sendRealWhatsapp')}</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ContractorDisputeModal
        log={selectedDisputeLog}
        isOpen={Boolean(selectedDisputeLog)}
        onClose={() => setSelectedDisputeLog(null)}
        onSubmitDispute={handleDisputeTwo}
        isSubmitting={Boolean(busyId)}
      />
    </div>
  );
}
