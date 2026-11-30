'use client';
import React, { useState, useEffect } from 'react';
import { X, ShieldAlert, AlertTriangle } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function ContractorDisputeModal({
  log,
  isOpen,
  onClose,
  onSubmitDispute,
  isSubmitting = false,
}) {
  const { t, formatCurrency } = useTranslation();
  const [reason, setReason] = useState('');
  const [adjustedRate, setAdjustedRate] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && log) {
      setReason('');
      setAdjustedRate('');
      setError('');
    }
  }, [isOpen, log?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !log) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError(t('contractor.reasonLabel'));
      return;
    }

    onSubmitDispute({
      workLogId: log.id,
      slipId: log.slipId,
      reason: reason.trim(),
      adjustedNetDue: adjustedRate !== '' ? parseFloat(adjustedRate) : null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispute-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-rose-200 relative max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 end-3 w-10 h-10 flex items-center justify-center text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-stone-100"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 mb-4 pe-8">
          <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 id="dispute-modal-title" className="font-bold text-[#18181B] text-base sm:text-lg">
              {t('contractor.disputeModalTitle')}
            </h2>
            <p className="text-xs text-[#52525B] font-mono break-words">{log.slipId} • {log.workerName}</p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl mb-4 text-xs space-y-1">
          <p className="font-bold text-amber-950 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('contractor.workerClaimLabel')}</span>
          </p>
          <p className="text-amber-900">
            {log.hours}h, {log.overtimeHours || 0}h OT, {t('common.dailyWage')}: {formatCurrency(log.dailyRateInr)}, {t('common.advance')}: {formatCurrency(log.advanceInr || 0)}
          </p>
          <p className="font-bold text-[#18181B] pt-1 tabular-nums">
            {t('common.netDue')}: {formatCurrency(log.netDueInr)}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="dispute-reason-input" className="block text-xs font-bold text-[#18181B] mb-1">
              {t('contractor.reasonLabel')}
            </label>
            <textarea
              id="dispute-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('contractor.reasonPlaceholder')}
              rows={3}
              className="w-full text-xs sm:text-sm p-3 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
            />
            {error && <p role="alert" className="text-xs text-rose-700 font-semibold mt-1">{error}</p>}
          </div>

          <div>
            <label htmlFor="dispute-amount-input" className="block text-xs font-bold text-[#18181B] mb-1">
              {t('contractor.suggestedAmountLabel')}
            </label>
            <input
              id="dispute-amount-input"
              type="number"
              min="0"
              value={adjustedRate}
              onChange={(e) => setAdjustedRate(e.target.value)}
              placeholder={String(log.netDueInr)}
              className="w-full min-h-[44px] text-xs sm:text-sm p-3 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white tabular-nums"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-300 text-[#18181B] font-semibold text-xs hover:bg-stone-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold text-xs shadow-sm disabled:opacity-50"
            >
              {t('contractor.submitDispute')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
