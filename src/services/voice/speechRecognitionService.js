/**
 * Speech Recognition Service
 * Clean facade wrapping browser STT + microphone stream lifecycle and structured errors.
 */

import speechProvider from '../speech/speechProvider.js';
import { getSpeechLangConfig } from './voiceLanguageConfig.js';

export const RECOGNITION_ERROR_KEYS = {
  MIC_PERMISSION_DENIED: 'bolo.errorMicDenied',
  MIC_NOT_FOUND: 'bolo.errorMicNotFound',
  SPEECH_UNSUPPORTED: 'bolo.errorSpeechUnsupported',
  SPEECH_NETWORK_ERROR: 'bolo.errorSpeechNetwork',
  NO_SPEECH_DETECTED: 'bolo.errorNoSpeech',
  SPEECH_SERVICE_BLOCKED: 'bolo.errorSpeechBlocked',
  LANGUAGE_NOT_SUPPORTED: 'bolo.errorLangUnsupported',
};

export function mapRecognitionErrorMessage(code, t = null) {
  const key = RECOGNITION_ERROR_KEYS[code];
  if (typeof t === 'function' && key) {
    return t(key);
  }
  return `Speech recognition unavailable (${code || 'UNKNOWN'}).`;
}

class SpeechRecognitionService {
  isSupported() {
    return speechProvider.browser.isSttSupported();
  }

  getBcp47(langCode) {
    return getSpeechLangConfig(langCode).bcp47;
  }

  async checkHealth(forceRefresh = false) {
    return speechProvider.checkHealth(forceRefresh);
  }

  getLanguageAvailability(langCode, health = null) {
    return speechProvider.getLanguageAvailability(langCode, health);
  }

  async start(options = {}) {
    return speechProvider.startRecording(options);
  }

  async stop(options = {}) {
    return speechProvider.stopRecording(options);
  }

  dispose() {
    if (speechProvider.browser?.isRecording) {
      speechProvider.stopRecording().catch(() => {});
    }
  }
}

export const speechRecognitionService = new SpeechRecognitionService();
export default speechRecognitionService;
