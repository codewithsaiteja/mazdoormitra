'use client';
import React from 'react';
import { Languages } from 'lucide-react';
import { LANGUAGES } from '@/i18n/config.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function LanguageSelector({ compact = false, className = '' }) {
  const { t, language, setLanguage, coverage } = useTranslation();

  return (
    <div
      className={`flex items-center gap-1 bg-white text-[#18181B] px-2 sm:px-2.5 py-1.5 rounded-lg border border-stone-200 shadow-sm min-h-[40px] ${className}`}
    >
      <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#075B35] shrink-0" aria-hidden="true" />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        aria-label={t('settings.languageAriaLabel')}
        className={`bg-transparent text-xs font-semibold text-[#18181B] outline-none cursor-pointer truncate ${
          compact ? 'max-w-[68px] min-[375px]:max-w-[92px] sm:max-w-[155px]' : 'max-w-[180px]'
        }`}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} className="text-zinc-900">
            {compact ? lang.nativeName : `${lang.nativeName} (${lang.name})`}
            {lang.reviewStatus !== 'verified' ? ' *' : ''}
          </option>
        ))}
      </select>
      {!compact && coverage && (
        <span
          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
            coverage.isReviewed
              ? 'bg-emerald-50 text-[#075B35] border border-emerald-200'
              : 'bg-amber-50 text-amber-900 border border-amber-200'
          }`}
          title={t('settings.coverageTitle', { percent: coverage.coveragePercent })}
        >
          {coverage.coveragePercent}%
        </span>
      )}
    </div>
  );
}
