'use client';
import React, { useState, useEffect } from 'react';
import { X, QrCode, Copy, ExternalLink, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function UpiPaymentModal({
  isOpen,
  onClose,
  workerId,
  contractorId,
  contractorName,
  workerName,
  workerUpi,
  amount = 0,
  slipCount = 0,
  onRecordPaymentSuccess,
}) {
  const { t, formatCurrency } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPaymentAmount(amount > 0 ? String(amount) : '');
      setErrorMsg('');
    }
  }, [isOpen, amount]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const numericAmount = Number(paymentAmount) || 0;
  const encodedPn = encodeURIComponent(workerName || 'Worker');
  const encodedTn = encodeURIComponent(`MazdoorMitra Wage Settlement - ${contractorName || 'Contractor'}`);
  const upiUri =
    numericAmount > 0 && workerUpi
      ? `upi://pay?pa=${workerUpi}&pn=${encodedPn}&am=${numericAmount}&cu=INR&tn=${encodedTn}`
      : '';

  useEffect(() => {
    let active = true;
    if (!isOpen || !upiUri) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 200,
      margin: 1,
      color: { dark: '#063B25', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, upiUri]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (!upiUri) return;
    navigator.clipboard?.writeText(upiUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleManualRecordSettlement = async () => {
    setErrorMsg('');
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMsg(t('upi.invalidAmount'));
      return;
    }
    if (!contractorId) {
      setErrorMsg(t('upi.missingContractor'));
      return;
    }

    setIsRecordingPayment(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workerId,
          contractorId,
          amountInr: numericAmount,
          method: paymentMethod,
          reference: `${paymentMethod}/MM${Date.now().toString().slice(-6)}`,
          notes: `Payment receipt across ${slipCount} shifts`,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onRecordPaymentSuccess?.();
        onClose();
      } else {
        setErrorMsg(json.error || t('upi.paymentFailed'));
      }
    } catch (e) {
      setErrorMsg(t('common.networkError'));
    } finally {
      setIsRecordingPayment(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
    >
      <div className="bg-white rounded-2xl max-w-sm w-full p-4 sm:p-6 shadow-2xl border border-stone-200 relative max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 end-3 w-10 h-10 flex items-center justify-center text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-stone-100"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="text-center space-y-1 mb-4 pt-1">
          <span
            id="upi-modal-title"
            className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#075B35] bg-[#f1f8f4] px-3 py-1 rounded-md border border-[#badcc8]"
          >
            {t('upi.modalTitle')}
          </span>
          <h2 className="font-bold text-[#18181B] text-lg pt-1">{contractorName}</h2>
          <p className="text-xs text-[#52525B] break-words">
            {t('upi.payeeLabel')}: {workerName} {workerUpi ? `(${workerUpi})` : ''}
          </p>
        </div>

        <div className="bg-[#063B25] text-white p-4 rounded-xl text-center mb-4">
          <span className="text-xs text-emerald-200 block">{t('upi.balanceDue')}</span>
          <span className="text-3xl font-extrabold tabular-nums">{formatCurrency(amount)}</span>
        </div>

        {amount <= 0 ? (
          <div className="bg-[#f1f8f4] border border-[#badcc8] p-4 rounded-xl text-center space-y-1.5 mb-3">
            <CheckCircle2 className="w-8 h-8 text-[#075B35] mx-auto" aria-hidden="true" />
            <p className="font-bold text-[#063B25] text-xs">{t('upi.settledMessage')}</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 mb-3 text-xs">
              <div className="min-[360px]:col-span-2">
                <label htmlFor="upi-amount-input" className="block text-[11px] font-bold text-[#52525B] mb-1">
                  {t('upi.amountLabel')}
                </label>
                <input
                  id="upi-amount-input"
                  type="number"
                  min="1"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full min-h-[42px] p-2.5 rounded-xl border border-stone-300 font-bold text-[#18181B] bg-[#FAFAF7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="upi-method-select" className="block text-[11px] font-bold text-[#52525B] mb-1">
                  {t('upi.methodLabel')}
                </label>
                <select
                  id="upi-method-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full min-h-[42px] p-2.5 rounded-xl border border-stone-300 font-semibold text-[#18181B] bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">{t('upi.methodCash')}</option>
                  <option value="BANK_TRANSFER">{t('upi.methodBank')}</option>
                </select>
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-col items-center justify-center bg-[#FAFAF7] p-3.5 rounded-xl border border-stone-200 mb-4">
              <div className="w-36 h-36 sm:w-40 sm:h-40 bg-white p-2 rounded-xl shadow-sm border border-stone-200 flex items-center justify-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="UPI QR Code" className="w-full h-full object-contain" />
                ) : (
                  <span className="text-[11px] text-[#52525B] text-center">
                    {!workerUpi ? t('upi.addUpiHint') : t('upi.enterPositiveHint')}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium text-[#52525B] mt-2 flex items-center gap-1 text-center">
                <QrCode className="w-3.5 h-3.5 text-[#075B35] shrink-0" aria-hidden="true" />
                <span>{t('upi.scanHint')}</span>
              </span>
            </div>

            <div className="space-y-2">
              <a
                href={upiUri || '#'}
                onClick={(e) => {
                  if (!upiUri) e.preventDefault();
                }}
                aria-disabled={!upiUri}
                className={`w-full min-h-[46px] py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm ${
                  upiUri ? 'bg-[#075B35] hover:bg-[#063B25] text-white' : 'bg-stone-200 text-stone-500 cursor-not-allowed'
                }`}
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>{t('upi.openUpiApp')}</span>
              </a>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!upiUri}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-300 text-[#18181B] font-semibold text-xs hover:bg-stone-50 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copied ? t('upi.copiedLink') : t('upi.copyLink')}</span>
              </button>

              <button
                type="button"
                onClick={handleManualRecordSettlement}
                disabled={isRecordingPayment || numericAmount <= 0}
                className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#f1f8f4] hover:bg-[#dceee3] text-[#075B35] border border-[#badcc8] font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isRecordingPayment ? t('upi.recording') : t('upi.recordReceipt')}</span>
              </button>
            </div>
          </>
        )}

        <p className="text-[11px] text-[#52525B] text-center mt-3 leading-relaxed">{t('upi.disclaimer')}</p>
      </div>
    </div>
  );
}
