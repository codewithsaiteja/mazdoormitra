/**
 * Persistent Voice Preferences Store (localStorage + Server Profile Sync)
 */

const STORAGE_KEY = 'mm_voice_prefs';

export const VALID_VOICE_GENDERS = ['auto', 'female', 'male'];

export const DEFAULT_VOICE_PREFERENCES = {
  voiceGender: 'auto',
  speechRate: 0.95,
  speechPitch: 1.0,
};

const listeners = new Set();

export function clampSpeechNumber(value, fallback, min = 0.6, max = 1.5) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

export function normalizeVoicePreferences(raw = {}) {
  const gender = VALID_VOICE_GENDERS.includes(String(raw?.voiceGender || '').toLowerCase())
    ? String(raw.voiceGender).toLowerCase()
    : DEFAULT_VOICE_PREFERENCES.voiceGender;

  return {
    voiceGender: gender,
    speechRate: clampSpeechNumber(raw?.speechRate, DEFAULT_VOICE_PREFERENCES.speechRate, 0.7, 1.4),
    speechPitch: clampSpeechNumber(raw?.speechPitch, DEFAULT_VOICE_PREFERENCES.speechPitch, 0.7, 1.3),
  };
}

export function getVoicePreferences() {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFERENCES };
    return normalizeVoicePreferences(JSON.parse(raw));
  } catch (e) {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
}

export function setVoicePreferencesLocal(prefs = {}) {
  const normalized = normalizeVoicePreferences({
    ...getVoicePreferences(),
    ...prefs,
  });

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch (e) {
      // Safe no-op if storage quota is restricted
    }
  }

  listeners.forEach((cb) => {
    try {
      cb(normalized);
    } catch (e) {
      // Listener errors should not break preference updates
    }
  });

  return normalized;
}

export function hydrateVoicePreferencesFromUser(user) {
  const lp = user?.languagePreference;
  if (!lp) return getVoicePreferences();
  return setVoicePreferencesLocal({
    voiceGender: lp.voiceGender || DEFAULT_VOICE_PREFERENCES.voiceGender,
    speechRate: lp.speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate,
    speechPitch: lp.speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch,
  });
}

export async function saveVoicePreferences(prefs = {}, language = null) {
  const normalized = setVoicePreferencesLocal(prefs);
  if (typeof fetch === 'undefined') {
    return { ok: true, preferences: normalized, persistedToServer: false };
  }

  try {
    const payload = { ...normalized };
    if (language) payload.language = language;
    const res = await fetch('/api/profile/language', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        preferences: normalized,
        persistedToServer: false,
        error: data?.error || 'Failed to save voice preferences',
      };
    }
    return {
      ok: true,
      preferences: normalizeVoicePreferences(data),
      persistedToServer: true,
    };
  } catch (err) {
    return {
      ok: false,
      preferences: normalized,
      persistedToServer: false,
      error: err.message,
    };
  }
}

export function subscribeVoicePreferences(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  return () => listeners.delete(callback);
}
