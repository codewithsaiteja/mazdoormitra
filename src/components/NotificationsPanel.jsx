'use client';
import React from 'react';
import { Bell, CheckCheck, Info } from 'lucide-react';
import BackButton from './BackButton.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function NotificationsPanel({
  notifications = [],
  channels = {},
  onMarkRead,
  onBack,
}) {
  const { t, formatDate } = useTranslation();

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {onBack && (
        <div>
          <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
        </div>
      )}
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-[#18181B]">{t('notifications.title')}</h1>
        <p className="text-xs text-[#52525B] mt-1 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
          <span>{t('notifications.channelInfo')}</span>
        </p>
      </div>

      {/* Transparent Channel Status */}
      <div className="bg-white rounded-xl border border-stone-200 p-3 flex flex-wrap gap-2 text-xs font-semibold shadow-sm">
        <span className="bg-[#f1f8f4] text-[#075B35] border border-[#badcc8] px-2.5 py-1 rounded-md">
          {t('notifications.inAppActive')}
        </span>
        <span
          className={`px-2.5 py-1 rounded-md border ${
            channels.whatsappConfigured
              ? 'bg-[#f1f8f4] text-[#075B35] border-[#badcc8]'
              : 'bg-stone-100 text-[#52525B] border-stone-200'
          }`}
        >
          {t('notifications.whatsappLabel')}: {channels.whatsappConfigured ? t('notifications.configured') : t('notifications.notConfigured')}
        </span>
        <span
          className={`px-2.5 py-1 rounded-md border ${
            channels.smsConfigured
              ? 'bg-[#f1f8f4] text-[#075B35] border-[#badcc8]'
              : 'bg-stone-100 text-[#52525B] border-stone-200'
          }`}
        >
          {t('notifications.smsLabel')}: {channels.smsConfigured ? t('notifications.configured') : t('notifications.notConfigured')}
        </span>
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-dashed border-stone-300 text-center space-y-2">
          <Bell className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
          <p className="text-xs font-semibold text-[#52525B]">{t('notifications.empty')}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => {
            const isRead = n.status === 'READ';
            return (
              <div
                key={n.id}
                className={`bg-white rounded-xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  isRead ? 'border-stone-200 opacity-85' : 'border-[#075B35]/50 bg-[#f1f8f4]/30'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase bg-stone-100 text-[#52525B] px-2 py-0.5 rounded">
                      {n.type === 'IN_APP' ? t('notifications.typeInApp') : n.type}
                    </span>
                    <span className="text-[11px] text-[#52525B]">{formatDate(n.createdAt)}</span>
                  </div>
                  <h2 className="font-bold text-sm text-[#18181B]">{n.title}</h2>
                  <p className="text-xs text-[#52525B] leading-relaxed break-words">{n.message}</p>
                </div>

                {!isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead?.(n.id)}
                    className="shrink-0 min-h-[42px] text-xs font-semibold text-[#075B35] bg-[#f1f8f4] hover:bg-[#dceee3] border border-[#badcc8] px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('notifications.markRead')}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
