'use client';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_LANGUAGE,
  getLanguageMeta,
  resolveLangCode,
  translate,
  getTranslationCoverage,
  formatLocalizedCurrency,
  formatLocalizedDeduction,
  formatLocalizedDate,
} from './index.js';

const LanguageContext = createContext({
  language: DEFAULT_LANGUAGE,
  meta: getLanguageMeta(DEFAULT_LANGUAGE),
  coverage: getTranslationCoverage(DEFAULT_LANGUAGE),
  setLanguage: () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
  formatCurrency: (amt) => formatLocalizedCurrency(amt, DEFAULT_LANGUAGE),
  formatDeduction: (amt) => formatLocalizedDeduction(amt, DEFAULT_LANGUAGE),
  formatDate: (d) => formatLocalizedDate(d, DEFAULT_LANGUAGE),
});

export function LanguageProvider({ children, initialLanguage = null }) {
  const [language, setLanguageState] = useState(initialLanguage || DEFAULT_LANGUAGE);

  // Hydrate saved preference from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mm_language');
      if (saved) {
        setLanguageState(resolveLangCode(saved));
      }
    }
  }, []);

  const meta = getLanguageMeta(language);
  const coverage = getTranslationCoverage(language);

  // Update <html lang="..." dir="rtl|ltr"> automatically on language switch
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = meta.bcp47 || language;
      document.documentElement.dir = meta.dir || 'ltr';
    }
  }, [language, meta]);

  const setLanguage = useCallback(async (newLang, persistToServer = true) => {
    const resolved = resolveLangCode(newLang);
    setLanguageState(resolved);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mm_language', resolved);
    }
    if (persistToServer) {
      try {
        await fetch('/api/profile/language', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: resolved }),
        });
      } catch (e) {
        // Ignore if unauthenticated or offline; localStorage still persists
      }
    }
  }, []);

  const t = useCallback(
    (key, params = {}) => translate(language, key, params),
    [language]
  );

  const formatCurrency = useCallback(
    (amount) => formatLocalizedCurrency(amount, language),
    [language]
  );

  const formatDeduction = useCallback(
    (amount) => formatLocalizedDeduction(amount, language),
    [language]
  );

  const formatDate = useCallback(
    (dateStr) => formatLocalizedDate(dateStr, language),
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        meta,
        coverage,
        setLanguage,
        t,
        formatCurrency,
        formatDeduction,
        formatDate,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}
