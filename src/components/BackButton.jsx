'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

/**
 * Reusable accessible BackButton with safe fallback routing and unsaved-form guard.
 */
export default function BackButton({
  fallbackHref = '/dashboard',
  onBack = null,
  label = null,
  isDirty = false,
  confirmMessage = null,
  className = '',
}) {
  const router = useRouter();
  const { t } = useTranslation();

  const handleClick = () => {
    if (isDirty && typeof window !== 'undefined') {
      const confirmed = window.confirm(confirmMessage || t('back.unsavedConfirm'));
      if (!confirmed) return;
    }

    if (typeof onBack === 'function') {
      onBack();
      return;
    }

    if (
      typeof window !== 'undefined' &&
      window.__mmHasInAppHistory &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs sm:text-sm font-semibold text-[#18181B] shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075B35] ${className}`}
    >
      <ArrowLeft className="w-4 h-4 text-[#075B35] shrink-0 rtl:rotate-180" aria-hidden="true" />
      <span>{label || t('back.goBack')}</span>
    </button>
  );
}
