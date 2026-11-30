/**
 * Speech Synthesis Service
 * Manages browser SpeechSynthesis voice discovery, BCP-47 + gender matching,
 * honest fallback reporting, sentence chunking, cancellation, and external TTS adapter hooks.
 */

import {
  getSpeechLangConfig,
  getVoiceLocaleCandidates,
  classifyVoiceGender,
} from './voiceLanguageConfig.js';
import { getVoicePreferences } from './voicePreferences.js';

export function chunkSpeechText(text, maxLength = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLength) return [clean];

  const sentenceParts = clean.split(/(?<=[।.!?])\s+/u).filter(Boolean);
  const chunks = [];
  let current = '';

  const pushWordSplit = (segment) => {
    const words = segment.split(' ');
    let buf = '';
    for (const word of words) {
      if (!buf) {
        buf = word;
      } else if (`${buf} ${word}`.length <= maxLength) {
        buf = `${buf} ${word}`;
      } else {
        chunks.push(buf);
        buf = word;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const part of sentenceParts) {
    if (part.length > maxLength) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(part);
      continue;
    }

    if (!current) {
      current = part;
    } else if (`${current} ${part}`.length <= maxLength) {
      current = `${current} ${part}`;
    } else {
      chunks.push(current);
      current = part;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

/**
 * Selects the best voice for target language & requested gender without fabricating unavailable voices.
 */
export function selectBestVoice(voices = [], langCode = 'en', requestedGender = 'auto') {
  const list = Array.isArray(voices) ? voices : [];
  const candidates = getVoiceLocaleCandidates(langCode);
  const baseLang = String(langCode || 'en').split('-')[0].toLowerCase();
  const normalizedGender =
    requestedGender === 'female' || requestedGender === 'male' ? requestedGender : 'auto';

  // Tiered matching for target language
  const exactLocaleVoices = list.filter((v) =>
    candidates.includes(String(v.lang || '').toLowerCase())
  );
  const prefixVoices =
    exactLocaleVoices.length > 0
      ? exactLocaleVoices
      : list.filter((v) => String(v.lang || '').toLowerCase().startsWith(baseLang));

  const languageMatched = prefixVoices.length > 0;
  const fallbackPool =
    languageMatched
      ? prefixVoices
      : list.filter((v) => String(v.lang || '').toLowerCase() === 'en-in');
  const effectivePool = fallbackPool.length > 0 ? fallbackPool : list;

  if (effectivePool.length === 0) {
    return {
      voice: null,
      languageMatched: false,
      requestedGender: normalizedGender,
      matchedGender: 'none',
      genderMatched: false,
      availableForLangCount: 0,
      fallbackReason: 'NO_BROWSER_VOICES',
    };
  }

  if (normalizedGender !== 'auto') {
    const exactGenderMatch = effectivePool.find(
      (v) => classifyVoiceGender(v) === normalizedGender
    );
    if (exactGenderMatch) {
      return {
        voice: exactGenderMatch,
        languageMatched,
        requestedGender: normalizedGender,
        matchedGender: normalizedGender,
        genderMatched: true,
        availableForLangCount: prefixVoices.length,
        fallbackReason: languageMatched ? null : 'NO_NATIVE_LANG_VOICE',
      };
    }

    // Requested gender unavailable in native language pool
    return {
      voice: effectivePool[0],
      languageMatched,
      requestedGender: normalizedGender,
      matchedGender: classifyVoiceGender(effectivePool[0]),
      genderMatched: false,
      availableForLangCount: prefixVoices.length,
      fallbackReason: languageMatched ? 'NO_EXPLICIT_GENDER_VOICE' : 'NO_NATIVE_LANG_VOICE',
    };
  }

  // Auto mode: prefer Indian/default voice cleanly
  const defaultVoice =
    effectivePool.find((v) => v.default) ||
    effectivePool[0];

  return {
    voice: defaultVoice,
    languageMatched,
    requestedGender: 'auto',
    matchedGender: classifyVoiceGender(defaultVoice),
    genderMatched: true,
    availableForLangCount: prefixVoices.length,
    fallbackReason: languageMatched ? null : 'NO_NATIVE_LANG_VOICE',
  };
}

class SpeechSynthesisService {
  constructor() {
    this.speaking = false;
    this.speechToken = 0;
    this.activeAudio = null;
    this.externalAdapter = null;
    this.stateListeners = new Set();
    this.voiceListeners = new Set();
    this.voicesChangedAttached = false;
  }

  isSupported() {
    return typeof window !== 'undefined' && Boolean(window.speechSynthesis);
  }

  subscribeState(cb) {
    if (typeof cb !== 'function') return () => {};
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  setSpeaking(flag) {
    this.speaking = Boolean(flag);
    this.stateListeners.forEach((cb) => {
      try {
        cb(this.speaking);
      } catch (e) {}
    });
  }

  registerExternalTtsAdapter(fn) {
    this.externalAdapter = typeof fn === 'function' ? fn : null;
  }

  ensureVoicesChangedListener() {
    if (!this.isSupported() || this.voicesChangedAttached) return;
    this.voicesChangedAttached = true;
    const handler = () => {
      const voices = this.getVoicesSync();
      this.voiceListeners.forEach((cb) => {
        try {
          cb(voices);
        } catch (e) {}
      });
    };
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', handler);
    } catch (e) {
      if ('onvoiceschanged' in window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = handler;
      }
    }
  }

  subscribeVoicesChanged(cb) {
    if (typeof cb !== 'function') return () => {};
    this.ensureVoicesChangedListener();
    this.voiceListeners.add(cb);
    return () => this.voiceListeners.delete(cb);
  }

  getVoicesSync() {
    if (!this.isSupported()) return [];
    try {
      return window.speechSynthesis.getVoices() || [];
    } catch (e) {
      return [];
    }
  }

  async loadVoices(timeoutMs = 1200) {
    if (!this.isSupported()) return [];
    const current = this.getVoicesSync();
    if (current.length > 0) return current;

    return new Promise((resolve) => {
      let finished = false;
      const done = (voices) => {
        if (finished) return;
        finished = true;
        unsub();
        clearTimeout(timer);
        resolve(voices);
      };
      const unsub = this.subscribeVoicesChanged((v) => {
        if (v && v.length > 0) done(v);
      });
      const timer = setTimeout(() => done(this.getVoicesSync()), timeoutMs);
    });
  }

  inspectVoiceAvailability(langCode = 'en', requestedGender = null) {
    if (!this.isSupported()) {
      return {
        supported: false,
        voice: null,
        languageMatched: false,
        requestedGender: requestedGender || 'auto',
        matchedGender: 'none',
        genderMatched: false,
        availableForLangCount: 0,
        fallbackReason: 'UNSUPPORTED',
      };
    }
    const prefs = getVoicePreferences();
    const gender = requestedGender || prefs.voiceGender || 'auto';
    const voices = this.getVoicesSync();
    return {
      supported: true,
      ...selectBestVoice(voices, langCode, gender),
    };
  }

  stop() {
    this.speechToken++;
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch (e) {}
      this.activeAudio = null;
    }
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
    this.setSpeaking(false);
  }

  async speak(text, options = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return { ok: false, reason: 'EMPTY_TEXT' };

    const storedPrefs = getVoicePreferences();
    const lang = options.lang || 'en';
    const voiceGender = options.voiceGender || storedPrefs.voiceGender || 'auto';
    const speechRate = options.speechRate ?? storedPrefs.speechRate ?? 0.95;
    const speechPitch = options.speechPitch ?? storedPrefs.speechPitch ?? 1.0;

    // Prevent overlapping utterances cleanly
    this.stop();
    const myToken = this.speechToken;
    this.setSpeaking(true);

    // Try optional external/server TTS adapter (e.g. Grok audio) if requested
    if (options.useExternalAdapter !== false && this.externalAdapter) {
      try {
        const externalRes = await this.externalAdapter({
          text: cleanText,
          lang,
          voiceGender,
          speechRate,
          speechPitch,
        });
        if (myToken !== this.speechToken) {
          return { ok: false, cancelled: true };
        }
        if (externalRes?.audioDataUrl) {
          const audio = new Audio(externalRes.audioDataUrl);
          audio.playbackRate = speechRate;
          this.activeAudio = audio;
          audio.onended = () => {
            if (this.activeAudio === audio) this.activeAudio = null;
            if (myToken === this.speechToken) this.setSpeaking(false);
            options.onEnd?.();
          };
          audio.onerror = () => {
            if (this.activeAudio === audio) this.activeAudio = null;
            if (myToken === this.speechToken) this.setSpeaking(false);
          };
          await audio.play();
          return {
            ok: true,
            provider: externalRes.provider || 'external-tts',
            voiceGender,
          };
        }
      } catch (e) {
        // Fallback transparently to browser SpeechSynthesis
      }
    }

    if (!this.isSupported()) {
      this.setSpeaking(false);
      return { ok: false, reason: 'UNSUPPORTED' };
    }

    const voices = await this.loadVoices(600);
    if (myToken !== this.speechToken) {
      return { ok: false, cancelled: true };
    }

    const cfg = getSpeechLangConfig(lang);
    const selection = selectBestVoice(voices, lang, voiceGender);
    const chunks = chunkSpeechText(cleanText, 180);

    const speakChunkIndex = (idx) => {
      if (myToken !== this.speechToken || idx >= chunks.length) {
        if (myToken === this.speechToken) {
          this.setSpeaking(false);
          options.onEnd?.();
        }
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        utterance.lang = selection.voice?.lang || cfg.bcp47;
        utterance.rate = speechRate;
        utterance.pitch = speechPitch;
        if (selection.voice) utterance.voice = selection.voice;

        utterance.onend = () => speakChunkIndex(idx + 1);
        utterance.onerror = () => {
          if (myToken === this.speechToken) {
            this.setSpeaking(false);
            options.onError?.();
          }
        };
        window.speechSynthesis.speak(utterance);
      } catch (e) {
        if (myToken === this.speechToken) {
          this.setSpeaking(false);
        }
      }
    };

    speakChunkIndex(0);
    return {
      ok: true,
      provider: 'browser-tts',
      selection,
    };
  }
}

export const speechSynthesisService = new SpeechSynthesisService();
export default speechSynthesisService;
