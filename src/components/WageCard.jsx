'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldAlert,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Calendar,
  Building2,
  MessageCircle,
  ExternalLink,
  WifiOff,
} from 'lucide-react';
import speechProvider from '@/services/speech/speechProvider.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function WageCard({
  log,
  onVerify,
  onDispute,
  onWorkerResponse,
  isContractorView = false,
}) {
  const { t, language, formatCurrency, formatDeduction, formatDate } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showReplyBox, setShowReplyBox] = useState(false);

  if (!log) return null;

  const status = (log.status || 'PENDING').toUpperCase();
  const isOfflineItem = Boolean(log.isOfflineQueued);

  let statusBadge = {
    bg: 'bg-amber-50 text-amber-900 border-amber-300',
    icon: Clock,
    label: t('status.PENDING'),
  };

  if (isOfflineItem) {
    statusBadge = {
      bg: 'bg-amber-50 text-amber-950 border-amber-400',
      icon: WifiOff,
      label: t('common.offlineSaved'),
    };
  } else if (status === 'VERIFIED') {
    statusBadge = {
      bg: 'bg-emerald-50 text-[#075B35] border-emerald-300',
      icon: CheckCircle2,
      label: t('status.VERIFIED'),
    };
  } else if (status === 'DISPUTED') {
    statusBadge = {
      bg: 'bg-rose-50 text-rose-900 border-rose-300',
      icon: ShieldAlert,
      label: t('status.DISPUTED'),
    };
  } else if (status === 'UNCONTESTED') {
    statusBadge = {
      bg: 'bg-blue-50 text-blue-900 border-blue-300',
      icon: Clock,
      label: t('status.UNCONTESTED'),
    };
  }

  const StatusIcon = statusBadge.icon;

  const handlePlayVoice = () => {
    if (log.audioUrl && log.audioUrl.startsWith('data:audio')) {
      const audio = new Audio(log.audioUrl);
      setIsPlayingAudio(true);
      audio.play().catch(() => {
        speechProvider.speak(log.transcript, log.language || language);
        setTimeout(() => setIsPlayingAudio(false), 3500);
      });
      audio.onended = () => setIsPlayingAudio(false);
    } else {
      setIsPlayingAudio(true);
      speechProvider.speak(log.transcript, log.language || language);
      setTimeout(() => setIsPlayingAudio(false), 3500);
    }
  };

  return (
    <article className="bg-white rounded-xl border border-stone-200 shadow-sm hover:border-stone-300 transition-colors overflow-hidden">
      <div className="p-3.5 sm:p-4 border-b border-stone-100 flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {isOfflineItem ? (
              <span className="font-mono text-[11px] font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                {log.slipId}
              </span>
            ) : (
              <Link
                href={`/slips/${log.slipId || log.id}`}
                className="font-mono text-[11px] font-bold text-[#075B35] bg-[#f1f8f4] hover:bg-[#dceee3] px-2 py-0.5 rounded-md border border-[#badcc8] inline-flex items-center gap-1"
              >
                <span>{log.slipId}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}
            <span className={`text-[11px] px-2 py-0.5 rounded-md font-semibold border inline-flex items-center gap-1 ${statusBadge.bg}`}>
              <StatusIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{statusBadge.label}</span>
            </span>
          </div>
          <h3 className="font-bold text-[#18181B] text-sm flex items-center gap-1.5 pt-0.5 min-w-0">
            <Building2 className="w-4 h-4 text-[#075B35] shrink-0" aria-hidden="true" />
            <span className="truncate">{log.site}</span>
          </h3>
          <p className="text-xs text-[#52525B] flex items-center gap-1 flex-wrap">
            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{formatDate(log.date)}</span>
            <span aria-hidden="true">•</span>
            <span className="truncate">
              {isContractorView
                ? `${t('common.worker')}: ${log.workerName}`
                : `${t('common.contractor')}: ${log.contractorName}`}
            </span>
          </p>
        </div>

        <div className="text-end shrink-0">
          <span className="text-[10px] text-[#52525B] uppercase tracking-wider block font-semibold">
            {t('common.netDue')}
          </span>
          <span className="text-lg sm:text-xl font-extrabold text-[#075B35] tabular-nums">
            {formatCurrency(log.netDueInr ?? 0)}
          </span>
        </div>
      </div>

      {/* 4-column Wage Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 sm:divide-x rtl:sm:divide-x-reverse divide-stone-200 bg-[#FAFAF7] border-b border-stone-100 text-center py-2.5 px-2 text-xs">
        <div className="px-1">
          <span className="text-[#52525B] text-[10px] font-medium block">{t('common.hours')}</span>
          <span className="font-bold text-[#18181B] tabular-nums">
            {log.hours ?? 8}h {log.overtimeHours ? `+${log.overtimeHours}h` : ''}
          </span>
        </div>
        <div className="px-1">
          <span className="text-[#52525B] text-[10px] font-medium block">{t('common.dailyWage')}</span>
          <span className="font-bold text-[#18181B] tabular-nums">{formatCurrency(log.dailyRateInr ?? 0)}</span>
        </div>
        <div className="px-1">
          <span className="text-[#52525B] text-[10px] font-medium block">{t('common.overtime')}</span>
          <span className="font-bold text-[#075B35] tabular-nums">+{formatCurrency(log.overtimeInr ?? 0)}</span>
        </div>
        <div className="px-1">
          <span className="text-[#52525B] text-[10px] font-medium block">{t('common.advance')}</span>
          <span className="font-bold text-rose-700 tabular-nums">{formatDeduction(log.advanceInr ?? 0)}</span>
        </div>
      </div>

      {status === 'DISPUTED' && (
        <div className="bg-rose-50/70 border-b border-rose-200 p-3 text-xs text-rose-950 space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 flex-1 min-w-0">
              <p className="font-bold">{t('contractor.reasonLabel')}</p>
              <p className="italic break-words">&ldquo;{log.disputeReason}&rdquo;</p>
              {log.disputedRate !== null && log.disputedRate !== undefined && (
                <p className="text-[11px] font-semibold text-rose-800 tabular-nums">
                  {t('contractor.suggestedAmountLabel')}: {formatCurrency(log.disputedRate)}
                </p>
              )}
              {log.disputeNotes && <p className="text-[11px] text-rose-800 break-words">{log.disputeNotes}</p>}
            </div>
          </div>

          {!isContractorView && onWorkerResponse && (
            <div className="pt-2 border-t border-rose-200/80 space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {log.disputedRate !== null && log.disputedRate !== undefined && (
                  <button
                    type="button"
                    onClick={() => onWorkerResponse(log.id, 'WORKER_ACCEPT')}
                    className="flex-1 min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold py-2 px-3 rounded-lg text-xs"
                  >
                    {t('hisaab.acceptSettlement', { amount: formatCurrency(log.disputedRate) })}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowReplyBox(!showReplyBox)}
                  className="flex-1 min-h-[44px] bg-white hover:bg-rose-100 text-rose-900 border border-rose-300 font-semibold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('hisaab.respondDispute')}</span>
                </button>
              </div>

              {showReplyBox && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={t('hisaab.replyPlaceholder')}
                    aria-label={t('hisaab.replyPlaceholder')}
                    className="flex-1 min-h-[42px] text-xs px-3 py-2 rounded-lg border border-rose-300 bg-white text-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (replyText.trim()) {
                        onWorkerResponse(log.id, 'WORKER_CONTEST', replyText.trim());
                        setReplyText('');
                        setShowReplyBox(false);
                      }
                    }}
                    className="min-h-[42px] bg-rose-700 hover:bg-rose-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs"
                  >
                    {t('common.send')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Voice Transcript & Playback */}
      <div className="p-3.5 bg-white">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs mb-1.5">
          <span className="text-[#52525B] font-semibold">{t('bolo.liveTranscript', { lang: log.language || language })}</span>
          <button
            type="button"
            onClick={handlePlayVoice}
            className="min-h-[38px] flex items-center gap-1.5 text-xs font-semibold text-[#075B35] bg-[#f1f8f4] hover:bg-[#dceee3] px-3 py-1.5 rounded-lg border border-[#badcc8]"
          >
            {isPlayingAudio ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                <span>{t('hisaab.playing')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#075B35]" aria-hidden="true" />
                <span>{t('hisaab.playVoice')}</span>
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-[#18181B] bg-[#FAFAF7] p-2.5 rounded-lg border border-stone-200/80 break-words leading-relaxed">
          &ldquo;{log.transcript}&rdquo;
        </p>
      </div>

      {/* Contractor Actions */}
      {isContractorView && status === 'PENDING' && onVerify && (
        <div className="p-3 bg-[#FAFAF7] border-t border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={() => onVerify?.(log)}
            className="flex-1 min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold py-2.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>1 — {t('contractor.confirmBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => onDispute?.(log)}
            className="flex-1 min-h-[44px] bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold py-2.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5"
          >
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            <span>2 — {t('contractor.disputeBtn')}</span>
          </button>
        </div>
      )}

      {/* Audit Trail */}
      {!isOfflineItem && (
        <div className="px-3.5 pb-2.5 pt-1 border-t border-stone-100 text-end">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            className="min-h-[36px] text-xs text-[#52525B] hover:text-[#18181B] font-semibold inline-flex items-center gap-1"
          >
            {isExpanded ? (
              <>
                <span>{t('hisaab.hideAudit')}</span>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>{t('hisaab.auditTrail')}</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            )}
          </button>

          {isExpanded && (
            <div className="mt-2 text-start bg-[#FAFAF7] p-3 rounded-lg border border-stone-200 text-xs space-y-1.5 text-[#18181B]">
              <p><strong>{t('hisaab.createdLabel')}:</strong> {new Date(log.createdAt).toLocaleString()}</p>
              {log.confirmedAt && (
                <p className="text-[#075B35]">
                  <strong>{t('hisaab.confirmedLabel')}:</strong> {new Date(log.confirmedAt).toLocaleString()}
                </p>
              )}
              {log.disputedAt && (
                <p className="text-rose-800">
                  <strong>{t('hisaab.disputedLabel')}:</strong> {new Date(log.disputedAt).toLocaleString()}
                </p>
              )}
              {log.verifications?.length > 0 && (
                <div className="pt-1.5 border-t border-stone-200 space-y-1">
                  <strong>{t('hisaab.verificationsLabel', { count: log.verifications.length })}:</strong>
                  {log.verifications.map((v, i) => (
                    <div key={v.id || i} className="text-[11px] text-[#52525B] ps-2.5 border-s-2 border-[#075B35]">
                      <span className="font-semibold text-[#18181B]">{v.action}</span> ({formatDate(v.timestamp)}): {v.reason} — {t('hisaab.originalClaimLabel')}: {formatCurrency(v.originalNetDue)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
