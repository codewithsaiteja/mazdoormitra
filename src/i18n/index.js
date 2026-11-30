import { LANGUAGES, DIALECTS, DEFAULT_LANGUAGE, getLanguageMeta } from './config.js';
import en from './translations/en.js';
import hi from './translations/hi.js';
import te from './translations/te.js';
import ta from './translations/ta.js';
import bn from './translations/bn.js';
import mr from './translations/mr.js';
import gu from './translations/gu.js';
import kn from './translations/kn.js';
import ml from './translations/ml.js';
import pa from './translations/pa.js';
import or from './translations/or.js';
import as from './translations/as.js';
import ur from './translations/ur.js';
import sa from './translations/sa.js';
import ne from './translations/ne.js';
import kok from './translations/kok.js';
import mai from './translations/mai.js';
import doi from './translations/doi.js';
import brx from './translations/brx.js';
import mni from './translations/mni.js';
import sat from './translations/sat.js';
import ks from './translations/ks.js';
import sd from './translations/sd.js';

export const TRANSLATIONS = {
  en,
  hi,
  te,
  ta,
  bn,
  mr,
  gu,
  kn,
  ml,
  pa,
  or,
  as,
  ur,
  sa,
  ne,
  kok,
  mai,
  doi,
  brx,
  mni,
  sat,
  ks,
  sd,
};

function flattenKeys(obj, prefix = '') {
  const keys = [];
  if (!obj || typeof obj !== 'object') return keys;
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, fullKey));
    } else if (typeof v === 'string') {
      keys.push(fullKey);
    }
  }
  return keys;
}

const EN_KEYS = flattenKeys(en);

function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  const parts = path.split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = cur[p];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

/**
 * Resolves a language or dialect code (e.g. 'hi-IN' -> 'hi', 'bho' -> 'hi')
 */
export function resolveLangCode(code) {
  if (!code) return DEFAULT_LANGUAGE;
  const lower = String(code).toLowerCase();
  const base = lower.split('-')[0];
  if (TRANSLATIONS[lower]) return lower;
  if (TRANSLATIONS[base]) return base;
  const dialect = DIALECTS.find((d) => d.code === lower);
  if (dialect && TRANSLATIONS[dialect.parentLang]) return dialect.parentLang;
  return DEFAULT_LANGUAGE;
}

const LOGGED_MISSING_KEYS = new Set();

function normalizeZeroAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || Object.is(num, -0) || Math.abs(num) < 0.005) {
    return 0;
  }
  return num;
}

/**
 * Translates a dot-path key into the target language with parameter interpolation.
 * In development mode, logs missing keys cleanly once per (lang, key) pair.
 */
export function translate(langCode, key, params = {}) {
  const resolved = resolveLangCode(langCode);
  const dict = TRANSLATIONS[resolved] || en;
  let template = getNestedValue(dict, key);
  if (template === undefined) {
    if (
      typeof process !== 'undefined' &&
      process.env?.NODE_ENV === 'development' &&
      resolved !== 'en'
    ) {
      const warnId = `${resolved}:${key}`;
      if (!LOGGED_MISSING_KEYS.has(warnId)) {
        LOGGED_MISSING_KEYS.add(warnId);
        console.warn(`[i18n] Missing translation key "${key}" for language "${resolved}"`);
      }
    }
    template = getNestedValue(en, key);
  }
  if (template === undefined) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
      const warnId = `en:${key}`;
      if (!LOGGED_MISSING_KEYS.has(warnId)) {
        LOGGED_MISSING_KEYS.add(warnId);
        console.warn(`[i18n] Missing master English translation key "${key}"`);
      }
    }
    return key;
  }

  return template.replace(/\{(\w+)\}/g, (_, paramName) => {
    return params[paramName] !== undefined && params[paramName] !== null
      ? String(params[paramName])
      : `{${paramName}}`;
  });
}

/**
 * Returns missing keys compared against English master dictionary
 */
export function getMissingTranslationKeys(langCode) {
  const resolved = resolveLangCode(langCode);
  const dict = TRANSLATIONS[resolved] || {};
  const missingKeys = [];
  for (const key of EN_KEYS) {
    if (getNestedValue(dict, key) === undefined) {
      missingKeys.push(key);
    }
  }
  return {
    code: resolved,
    totalKeys: EN_KEYS.length,
    missingCount: missingKeys.length,
    missingKeys,
  };
}

/**
 * Computes exact key coverage percentage against English master keys
 */
export function getTranslationCoverage(langCode) {
  const resolved = resolveLangCode(langCode);
  const meta = getLanguageMeta(resolved);
  const dict = TRANSLATIONS[resolved] || {};
  let translatedKeys = 0;

  for (const key of EN_KEYS) {
    if (getNestedValue(dict, key) !== undefined) {
      translatedKeys++;
    }
  }

  const totalKeys = EN_KEYS.length;
  const coveragePercent = totalKeys > 0 ? Math.round((translatedKeys / totalKeys) * 100) : 0;

  return {
    code: resolved,
    name: meta.name,
    nativeName: meta.nativeName,
    bcp47: meta.bcp47,
    dir: meta.dir,
    totalKeys,
    translatedKeys,
    coveragePercent,
    reviewStatus: meta.reviewStatus,
    isComplete: coveragePercent === 100,
    isReviewed: meta.reviewStatus === 'verified',
  };
}

export function getAllLanguagesCoverage() {
  return LANGUAGES.map((l) => getTranslationCoverage(l.code));
}

export function formatLocalizedCurrency(amount, langCode = 'en') {
  const meta = getLanguageMeta(resolveLangCode(langCode));
  const rounded = normalizeZeroAmount(Math.round(normalizeZeroAmount(amount)));
  try {
    return new Intl.NumberFormat(meta.bcp47 || 'en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(rounded);
  } catch (e) {
    return `₹${Math.round(rounded).toLocaleString('en-IN')}`;
  }
}

export function formatLocalizedDeduction(amount, langCode = 'en') {
  const rounded = normalizeZeroAmount(Math.round(normalizeZeroAmount(amount)));
  if (rounded <= 0) {
    return formatLocalizedCurrency(0, langCode);
  }
  return `-${formatLocalizedCurrency(rounded, langCode)}`;
}

export function formatLocalizedDate(dateInput, langCode = 'en') {
  if (!dateInput) return '';
  const meta = getLanguageMeta(resolveLangCode(langCode));
  try {
    const dt = new Date(dateInput);
    if (isNaN(dt.getTime())) return String(dateInput);
    return new Intl.DateTimeFormat(meta.bcp47 || 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch (e) {
    return String(dateInput);
  }
}

export { LANGUAGES, DIALECTS, DEFAULT_LANGUAGE, getLanguageMeta };
