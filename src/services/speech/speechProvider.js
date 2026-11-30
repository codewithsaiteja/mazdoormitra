/**
 * Unified Client Speech Provider Facade
 * Coordinates Grok STT/TTS + Server Indic Providers (/api/speech) + Browser Speech API Fallback.
 */

import BrowserSpeechProvider from './browserSpeechProvider.js';
import { getSpeechLangConfig } from './speechLanguageConfig.js';
import speechSynthesisService from '../voice/speechSynthesisService.js';
import { getVoicePreferences } from '../voice/voicePreferences.js';

class SpeechProviderFacade {
  constructor() {
    this.browser = new BrowserSpeechProvider();
    this.healthCache = null;

    speechSynthesisService.registerExternalTtsAdapter(async ({ text, lang, voiceGender }) => {
      if (typeof navigator === 'undefined' || !navigator.onLine) return null;
      const health = await this.checkHealth();
      if (!health?.grokConfigured) return null;

      const res = await fetch('/api/speech/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          lang: lang || 'auto',
          voiceGender: voiceGender || 'auto',
        }),
      });
      const json = await res.json();
      if (json.success && json.audioDataUrl) {
        return {
          audioDataUrl: json.audioDataUrl,
          provider: json.provider,
        };
      }
      return null;
    });
  }

  async checkHealth(forceRefresh = false) {
    if (this.healthCache && !forceRefresh) return this.healthCache;
    try {
      const res = await fetch('/api/speech/health');
      if (res.ok) {
        this.healthCache = await res.json();
        return this.healthCache;
      }
    } catch (e) {}
    return {
      grokConfigured: false,
      sarvamConfigured: false,
      bhashiniConfigured: false,
      activeVoiceMode: 'browser',
      browserSttAvailable: this.browser.isSttSupported(),
      browserTtsAvailable: this.browser.isTtsSupported(),
    };
  }

  getLanguageAvailability(langCode, health = null) {
    const cfg = getSpeechLangConfig(langCode);
    const hasGrok = Boolean(health?.grokConfigured);
    const hasServerProvider =
      hasGrok ||
      (health?.sarvamConfigured && cfg.sarvam) ||
      (health?.bhashiniConfigured && cfg.bhashini);
    const hasBrowserStt = this.browser.isSttSupported() && cfg.browserSttLikely;

    return {
      bcp47: cfg.bcp47,
      grokConfigured: hasGrok,
      sttAvailable: Boolean(hasServerProvider || hasBrowserStt),
      ttsAvailable: Boolean(hasGrok || (this.browser.isTtsSupported() && cfg.browserTtsLikely)),
      serverProviderAvailable: Boolean(hasServerProvider),
      browserFallbackOnly: !hasServerProvider && hasBrowserStt,
      requiresTextFallback: !hasServerProvider && !hasBrowserStt,
    };
  }

  async startRecording(options) {
    return await this.browser.startRecording(options);
  }

  /**
   * Stops recording; when Grok / Sarvam / Bhashini is configured on server and audio was captured,
   * prefers server STT (passing language='auto' for code-mixed speech when Grok is active),
   * and falls back cleanly to browser Web Speech transcript.
   */
  async stopRecording({ lang = 'auto', browserTranscript = '' } = {}) {
    const { audioDataUrl, noiseMetrics, browserConfidence } = await this.browser.stopRecording();
    let finalTranscript = browserTranscript.trim();
    let providerUsed = finalTranscript ? 'browser-web-speech' : 'none';
    let confidence = browserConfidence ?? (finalTranscript ? 0.88 : null);
    let detectedLanguage = null;
    let serverError = null;

    if (audioDataUrl && typeof navigator !== 'undefined' && navigator.onLine) {
      const health = await this.checkHealth();
      const cfg = getSpeechLangConfig(lang);
      const shouldUseServerStt =
        Boolean(health?.grokConfigured) ||
        (!finalTranscript &&
          ((health?.sarvamConfigured && cfg.sarvam) ||
            (health?.bhashiniConfigured && cfg.bhashini)));

      if (shouldUseServerStt) {
        try {
          const res = await fetch('/api/speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: audioDataUrl,
              lang: health?.grokConfigured ? 'auto' : lang,
            }),
          });
          const json = await res.json();
          if (json.success && json.transcript) {
            finalTranscript = json.transcript;
            providerUsed = json.provider;
            detectedLanguage = json.detectedLanguage || null;
            if (typeof json.confidence === 'number') {
              confidence = json.confidence;
            }
          } else if (!finalTranscript) {
            serverError = json.message || json.error;
          }
        } catch (err) {
          if (!finalTranscript) serverError = err.message;
        }
      }
    }

    if (noiseMetrics?.highNoiseDetected && (confidence === null || confidence > 0.72)) {
      confidence = 0.72;
    }

    return {
      audioDataUrl,
      transcript: finalTranscript,
      providerUsed,
      confidence,
      detectedLanguage,
      noiseMetrics,
      serverError,
    };
  }

  stopSpeaking() {
    speechSynthesisService.stop();
  }

  subscribeSpeaking(cb) {
    return speechSynthesisService.subscribeState(cb);
  }

  /**
   * Speaks text aloud via Grok TTS (/api/speech/tts) when configured and online,
   * automatically falling back to Browser SpeechSynthesis with user Voice Preferences.
   */
  async speak(text, lang = 'hi', options = {}) {
    if (!text) return false;
    const prefs = getVoicePreferences();
    const res = await speechSynthesisService.speak(text, {
      lang,
      voiceGender: options.voiceGender || prefs.voiceGender,
      speechRate: options.speechRate ?? prefs.speechRate,
      speechPitch: options.speechPitch ?? prefs.speechPitch,
      useExternalAdapter: options.useExternalAdapter,
      onEnd: options.onEnd,
      onError: options.onError,
    });
    return Boolean(res?.ok);
  }
}

export const speechProvider = new SpeechProviderFacade();
export default speechProvider;
