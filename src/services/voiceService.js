/**
 * MazdoorMitra Voice Service Facade (Preserves clean interface on top of speechProvider)
 */

import speechProvider from './speech/speechProvider.js';

const ERROR_KEYS = {
  MIC_PERMISSION_DENIED: 'bolo.errorMicDenied',
  MIC_NOT_FOUND: 'bolo.errorMicNotFound',
  SPEECH_UNSUPPORTED: 'bolo.errorSpeechUnsupported',
  SPEECH_NETWORK_ERROR: 'bolo.errorSpeechNetwork',
  NO_SPEECH_DETECTED: 'bolo.errorNoSpeech',
  SPEECH_SERVICE_BLOCKED: 'bolo.errorSpeechBlocked',
  LANGUAGE_NOT_SUPPORTED: 'bolo.errorLangUnsupported',
};

const ERROR_MESSAGES = {
  MIC_PERMISSION_DENIED: 'Microphone permission denied. Please enable mic access or type below.',
  MIC_NOT_FOUND: 'Microphone device not found. Please type your shift details below.',
  SPEECH_UNSUPPORTED: 'Speech recognition is unsupported in this browser. Please type below.',
  SPEECH_NETWORK_ERROR: 'Speech recognition network error. Type below or check connectivity.',
  NO_SPEECH_DETECTED: 'No speech was detected. Please speak clearly or type below.',
  SPEECH_SERVICE_BLOCKED: 'Browser speech recognition service is blocked.',
  LANGUAGE_NOT_SUPPORTED: 'This language is not supported by your browser speech engine. Please type below.',
};

export function getVoiceErrorMessage(code, t = null) {
  const key = ERROR_KEYS[code];
  if (typeof t === 'function' && key) {
    return t(key);
  }
  return ERROR_MESSAGES[code] || `Speech error (${code}). Please type your shift details below.`;
}

class VoiceService {
  constructor() {
    this.selectedLanguage = 'en';
  }

  isSpeechRecognitionSupported() {
    return speechProvider.browser.isSttSupported();
  }

  async startRecording(options = {}) {
    const lang = options.lang || this.selectedLanguage;
    return await speechProvider.startRecording({
      ...options,
      lang,
      onError: (err) => {
        const code = err?.code || err;
        if (options.onError) {
          options.onError({ code, message: getVoiceErrorMessage(code) });
        }
      },
    });
  }

  async stopRecording(opts = {}) {
    const res = await speechProvider.stopRecording({
      lang: opts.lang || this.selectedLanguage,
      browserTranscript: opts.browserTranscript || '',
    });
    return res.audioDataUrl;
  }

  async stopRecordingFull(opts = {}) {
    return await speechProvider.stopRecording({
      lang: opts.lang || this.selectedLanguage,
      browserTranscript: opts.browserTranscript || '',
    });
  }

  speak(text, lang = null, options = {}) {
    return speechProvider.speak(text, lang || this.selectedLanguage, options);
  }

  stopSpeaking() {
    speechProvider.stopSpeaking();
  }

  setLanguage(langCode) {
    if (langCode) this.selectedLanguage = langCode;
  }
}

export const voiceService = new VoiceService();
export default voiceService;
