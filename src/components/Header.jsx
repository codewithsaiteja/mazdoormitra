'use client';
import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, LogOut, Bell, AlertTriangle, User } from 'lucide-react';
import { BrandEmblem } from './BrandLogo.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import offlineSyncService from '@/services/offlineSync.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function Header({
  user = null,
  unreadNotifications = 0,
  onOpenNotifications,
  onOpenSettings,
  onLogout,
}) {
  const { t, coverage } = useTranslation();
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const unsubscribe = offlineSyncService.subscribe((event) => {
      if (event.type === 'NETWORK_CHANGE') {
        setIsOnline(event.isOnline);
      }
    });
    return () => unsubscribe();
  }, []);

  const userInitial = user?.name ? String(user.name).trim().charAt(0).toUpperCase() : null;

  return (
    <header className="sticky top-0 z-40 bg-[#063B25] text-white border-b border-white/10 shadow-sm">
      <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Official Brand Identity */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <div className="relative shrink-0">
            <BrandEmblem
              size={32}
              className="bg-white p-0.5 ring-1 ring-white/20 sm:w-9 sm:h-9"
            />
            <span
              aria-hidden="true"
              className={`sm:hidden absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#063B25] ${
                isOnline ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-bold text-xs min-[375px]:text-sm sm:text-base tracking-tight text-white truncate">
                {t('brand.name')}
              </span>
              {isOnline ? (
                <span
                  className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-100 bg-white/10 px-2 py-0.5 rounded-md border border-white/15 shrink-0"
                  title={t('common.online')}
                >
                  <Wifi className="w-2.5 h-2.5 text-emerald-300" aria-hidden="true" />
                  <span>{t('common.online')}</span>
                </span>
              ) : (
                <span
                  className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-amber-100 bg-amber-900/80 px-2 py-0.5 rounded-md border border-amber-400/50 shrink-0"
                  title={t('common.offlineSaved')}
                >
                  <WifiOff className="w-2.5 h-2.5 text-amber-300" aria-hidden="true" />
                  <span>{t('common.offlineSaved')}</span>
                </span>
              )}
            </div>
            <p className="hidden md:block text-[10px] text-[#F28C28] font-semibold tracking-wider uppercase truncate">
              {t('brand.tagline')}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 min-[375px]:gap-1.5 sm:gap-2 shrink-0">
          <LanguageSelector compact />

          {user && (
            <>
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={t('navigation.notifications')}
                title={t('navigation.notifications')}
                className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -end-1 bg-[#F28C28] text-white text-[10px] font-bold min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-[#063B25]">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label={t('navigation.settings')}
                  title={`${user.name} — ${t('navigation.settings')}`}
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 font-bold text-xs transition-colors"
                >
                  {userInitial ? (
                    <span aria-hidden="true">{userInitial}</span>
                  ) : (
                    <User className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                aria-label={t('navigation.logout')}
                title={t('navigation.logout')}
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-white/10 hover:bg-rose-700 text-white border border-white/15 transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Draft Dictionary Notice */}
      {coverage && !coverage.isReviewed && (
        <div className="bg-amber-50 border-t border-amber-200 text-amber-950 px-3 py-1 text-[11px] flex items-center justify-center gap-1.5 text-center">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {t('common.draftTranslationWarning')} ({coverage.name}: {coverage.coveragePercent}%)
          </span>
        </div>
      )}
    </header>
  );
}
