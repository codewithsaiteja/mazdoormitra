'use client';
import React, { useState } from 'react';
import { Check, Edit3, Building2, Clock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function SlipConfirmationCard({
  draftData,
  onConfirm,
  onEditField,
  isSubmitting = false,
}) {
  const { t, formatCurrency, formatDeduction } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [editWage, setEditWage] = useState('');
  const [editOt, setEditOt] = useState('');
  const [editAdv, setEditAdv] = useState('');

  if (!draftData) return null;

  const isConfirmed = draftData.status === 'PENDING' || draftData.status === 'VERIFIED';
  const isDailyMissing = draftData.dailyRateInr === undefined || draftData.dailyRateInr === null;
  const isOtMissing = (draftData.overtimeHours || 0) > 0 && (draftData.overtimeInr === undefined || draftData.overtimeInr === null);

  const openEditor = () => {
    setEditWage(draftData.dailyRateInr !== undefined && draftData.dailyRateInr !== null ? String(draftData.dailyRateInr) : '');
    setEditOt(draftData.overtimeInr !== undefined && draftData.overtimeInr !== null ? String(draftData.overtimeInr) : '0');
    setEditAdv(draftData.advanceInr !== undefined && draftData.advanceInr !== null ? String(draftData.advanceInr) : '0');
    setEditing(true);
  };

  const applyEdit = (e) => {
    e.preventDefault();
    setEditing(false);
    onEditField?.({
      dailyRateInr: editWage !== '' ? Number(editWage) : draftData.dailyRateInr,
      overtimeInr: editOt !== '' ? Number(editOt) : (draftData.overtimeInr || 0),
      advanceInr: editAdv !== '' ? Number(editAdv) : (draftData.advanceInr || 0),
    });
  };

  return (
    <div
      className={`bg-white rounded-2xl border-2 p-4 sm:p-5 shadow-sm ${
        isDailyMissing ? 'border-amber-400' : 'border-[#075B35]/40'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-100 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#f1f8f4] flex items-center justify-center text-[#075B35] shrink-0">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-[#18181B] text-sm sm:text-base truncate">
              {draftData.contractorName || t('common.contractor')}
            </h3>
            <p className="text-xs text-[#52525B] truncate">
              {draftData.site || t('common.site')}
              {draftData.date ? ` • ${draftData.date}` : ''}
            </p>
          </div>
        </div>
        <span
          className={`text-xs px-2.5 py-1 rounded-md font-semibold shrink-0 border ${
            isConfirmed
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : isDailyMissing
                ? 'bg-amber-50 text-amber-950 border-amber-300'
                : 'bg-emerald-50 text-[#075B35] border-emerald-300'
          }`}
        >
          {isConfirmed
            ? t('bolo.sentTitle')
            : isDailyMissing
              ? t('bolo.missingFieldsBadge')
              : t('bolo.draftTitle')}
        </span>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-2 gap-2.5 my-3">
        <div className="bg-[#FAFAF7] p-3 rounded-xl border border-stone-200">
          <span className="text-[#52525B] text-[11px] font-semibold block mb-0.5">{t('common.hours')}</span>
          <span className="font-bold text-[#18181B] text-base flex items-center gap-1 tabular-nums">
            <Clock className="w-4 h-4 text-[#075B35]" aria-hidden="true" />
            {draftData.hours ?? 8}h
          </span>
        </div>

        <div className="bg-[#FAFAF7] p-3 rounded-xl border border-stone-200">
          <span className="text-[#52525B] text-[11px] font-semibold block mb-0.5">{t('common.overtime')}</span>
          <span className="font-bold text-[#18181B] text-base tabular-nums">
            {draftData.overtimeHours || 0}h
          </span>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isDailyMissing
              ? 'bg-amber-50 border-amber-400'
              : 'bg-[#f1f8f4] border-[#badcc8]'
          }`}
        >
          <span
            className={`text-[11px] font-semibold mb-0.5 flex items-center gap-1 ${
              isDailyMissing ? 'text-amber-950' : 'text-[#075B35]'
            }`}
          >
            {isDailyMissing && <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />}
            <span>{t('common.dailyWage')}</span>
          </span>
          <span
            className={`font-extrabold block tabular-nums ${
              isDailyMissing ? 'text-amber-900 text-xs sm:text-sm' : 'text-[#063B25] text-lg sm:text-xl'
            }`}
          >
            {isDailyMissing ? t('bolo.missingSpeakHint') : formatCurrency(draftData.dailyRateInr)}
          </span>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isOtMissing
              ? 'bg-amber-50 border-amber-300'
              : 'bg-[#f1f8f4] border-[#badcc8]'
          }`}
        >
          <span className={`text-[11px] font-semibold block mb-0.5 ${isOtMissing ? 'text-amber-950' : 'text-[#075B35]'}`}>
            {t('common.overtime')}
          </span>
          <span className={`font-extrabold block tabular-nums ${isOtMissing ? 'text-amber-900 text-xs sm:text-sm' : 'text-[#063B25] text-lg sm:text-xl'}`}>
            {isOtMissing ? t('bolo.missingSpeakHint') : `+ ${formatCurrency(draftData.overtimeInr ?? 0)}`}
          </span>
        </div>

        <div className="bg-rose-50 p-3 rounded-xl border border-rose-200 col-span-2 flex items-center justify-between">
          <span className="text-rose-800 font-semibold text-xs">{t('common.advance')}</span>
          <span className="font-bold text-rose-800 text-base sm:text-lg tabular-nums">
            {formatDeduction(draftData.advanceInr ?? 0)}
          </span>
        </div>
      </div>

      {/* Net Due Banner */}
      {!isDailyMissing && (
        <div className="bg-[#063B25] text-white rounded-xl p-4 mt-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xs font-semibold text-emerald-200 block">{t('common.netDue')}</span>
            <span className="text-[11px] text-emerald-300 tabular-nums">
              {t('bolo.formulaLabel', {
                daily: formatCurrency(draftData.dailyRateInr ?? 0),
                ot: formatCurrency(draftData.overtimeInr ?? 0),
                advance: formatCurrency(draftData.advanceInr ?? 0),
              })}
            </span>
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums shrink-0">
            {formatCurrency(draftData.netDueInr ?? 0)}
          </span>
        </div>
      )}

      {/* Inline Editor */}
      {editing && !isConfirmed && (
        <form onSubmit={applyEdit} className="mt-3 p-3 bg-[#FAFAF7] rounded-xl border border-stone-200 space-y-3 text-xs">
          <p className="font-bold text-[#18181B]">{t('bolo.editFieldsTitle')}</p>
          <div className="grid grid-cols-1 min-[375px]:grid-cols-3 gap-2">
            <div>
              <label htmlFor="edit-wage" className="block text-[11px] font-semibold text-[#52525B] mb-1">
                {t('common.dailyWage')}
              </label>
              <input
                id="edit-wage"
                type="number"
                min="0"
                value={editWage}
                onChange={(e) => setEditWage(e.target.value)}
                className="w-full min-h-[42px] p-2 rounded-lg border border-stone-300 bg-white font-bold text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-ot" className="block text-[11px] font-semibold text-[#52525B] mb-1">
                {t('common.overtime')}
              </label>
              <input
                id="edit-ot"
                type="number"
                min="0"
                value={editOt}
                onChange={(e) => setEditOt(e.target.value)}
                className="w-full min-h-[42px] p-2 rounded-lg border border-stone-300 bg-white font-bold text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-adv" className="block text-[11px] font-semibold text-[#52525B] mb-1">
                {t('common.advance')}
              </label>
              <input
                id="edit-adv"
                type="number"
                min="0"
                value={editAdv}
                onChange={(e) => setEditAdv(e.target.value)}
                className="w-full min-h-[42px] p-2 rounded-lg border border-stone-300 bg-white font-bold text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="flex-1 min-h-[42px] py-2 rounded-lg border border-stone-300 font-semibold text-[#18181B]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[42px] py-2 rounded-lg bg-[#075B35] text-white font-semibold"
            >
              {t('bolo.recalculateBtn')}
            </button>
          </div>
        </form>
      )}

      {/* Confirm + Edit */}
      {!isConfirmed && !isDailyMissing && !editing && (
        <div className="mt-4 pt-3 border-t border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="flex-1 min-h-[50px] bg-[#075B35] hover:bg-[#063B25] text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm text-sm disabled:opacity-50"
          >
            <Check className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
            <span>{isSubmitting ? t('bolo.sending') : t('bolo.confirmAndSend')}</span>
          </button>

          <button
            type="button"
            onClick={openEditor}
            aria-label={t('bolo.editDetails')}
            title={t('bolo.editDetails')}
            className="min-h-[50px] px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 font-semibold text-xs flex items-center justify-center gap-1.5"
          >
            <Edit3 className="w-4 h-4 text-rose-700" aria-hidden="true" />
            <span>{t('common.edit')}</span>
          </button>
        </div>
      )}

      {isConfirmed && (
        <div className="mt-3.5 pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-[#52525B]">
          <span className="flex items-center gap-1 text-[#075B35] font-semibold">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{t('bolo.sentTitle')}</span>
          </span>
          <span className="font-mono text-[11px]">{draftData.slipId}</span>
        </div>
      )}
    </div>
  );
}
