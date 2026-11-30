'use client';
import React from 'react';
import { QrCode, FileDown, ExternalLink, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function WeeklyWageBillCard({
  billData,
  worker = {},
  onOpenUpiModal,
  onDownloadPdf,
}) {
  const { t, formatCurrency, formatDate } = useTranslation();
  if (!billData) return null;

  const contractorName = billData.contractorName || t('common.contractor');
  const amount = Number(billData.amount || 0);
  const logs = Array.isArray(billData.logs) ? billData.logs : [];
  const encodedPn = encodeURIComponent(worker.name || 'Worker');
  const encodedTn = encodeURIComponent(`MazdoorMitra Wage Bill - ${contractorName}`);
  const upiHref =
    amount > 0 && worker.upiId
      ? `upi://pay?pa=${worker.upiId}&pn=${encodedPn}&am=${amount}&cu=INR&tn=${encodedTn}`
      : null;

  return (
    <div className="bg-white rounded-2xl border border-stone-200 border-t-4 border-t-[#075B35] p-4 sm:p-5 shadow-sm space-y-3.5">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-100">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#b45512] bg-[#fff8ef] px-2 py-0.5 rounded-md border border-[#fed7a8]">
            {t('bolo.weeklyBillTitle')}
          </span>
          <h3 className="font-bold text-[#18181B] text-base mt-1 truncate">{contractorName}</h3>
          <p className="text-xs text-[#52525B]">
            {billData.slipCount || logs.length} {t('hisaab.slipListTitle')}
          </p>
        </div>
        <div className="text-end shrink-0">
          <span className="text-[10px] font-semibold text-[#52525B] uppercase block">{t('common.netDue')}</span>
          <span className="text-2xl font-extrabold text-[#075B35] tabular-nums">{formatCurrency(amount)}</span>
        </div>
      </div>

      {logs.length > 0 && (
        <div className="divide-y divide-stone-100 bg-[#FAFAF7] rounded-xl border border-stone-200 px-3 py-1 text-xs max-h-52 overflow-y-auto">
          {logs.map((l) => {
            const st = (l.status || 'PENDING').toUpperCase();
            return (
              <div key={l.id || l.slipId} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#18181B] truncate">
                    {formatDate(l.date)} • {l.site}
                  </p>
                  <p className="text-[11px] text-[#52525B] flex items-center gap-1">
                    {st === 'VERIFIED' ? (
                      <CheckCircle2 className="w-3 h-3 text-[#075B35]" aria-hidden="true" />
                    ) : st === 'DISPUTED' ? (
                      <ShieldAlert className="w-3 h-3 text-rose-600" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3 h-3 text-amber-600" aria-hidden="true" />
                    )}
                    <span>{t(`status.${st}`)}</span>
                    <span>• {l.hours}h</span>
                  </p>
                </div>
                <span className="font-bold text-[#075B35] shrink-0 tabular-nums">{formatCurrency(l.netDueInr)}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        {upiHref ? (
          <a
            href={upiHref}
            className="min-h-[46px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-xs px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-sm"
          >
            <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('upi.openUpiApp')} ({formatCurrency(amount)})</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onOpenUpiModal?.(billData)}
            className="min-h-[46px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-xs px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-sm"
          >
            <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('hisaab.upiBillBtn')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onDownloadPdf?.()}
          className="min-h-[46px] bg-[#063B25] hover:bg-[#042919] text-white font-semibold text-xs px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-sm"
        >
          <FileDown className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
          <span>{t('bolo.downloadDisputePdf')}</span>
        </button>
      </div>

      {upiHref && (
        <button
          type="button"
          onClick={() => onOpenUpiModal?.(billData)}
          className="w-full min-h-[42px] py-2 rounded-xl border border-[#badcc8] bg-[#f1f8f4] text-[#075B35] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[#dceee3]"
        >
          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('upi.modalTitle')} (QR)</span>
        </button>
      )}
    </div>
  );
}
