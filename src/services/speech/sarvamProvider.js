/**
 * Server-Side Sarvam AI (Saaras / Bulbul) Adapter
 * Credentials (SARVAM_API_KEY) remain strictly on the server.
 */

import { getSpeechLangConfig } from './speechLanguageConfig.js';

export function isSarvamConfigured() {
  return Boolean(process.env.SARVAM_API_KEY);
}

/**
 * Transcribes Base64 audio via Sarvam AI Speech-to-Text API
 */
export async function transcribeWithSarvam({ audioBase64, lang = 'hi' }) {
  if (!isSarvamConfigured()) {
    return {
      ok: false,
      provider: 'sarvam',
      errorCode: 'API_KEY_MISSING',
      message: 'SARVAM_API_KEY not configured on server.',
    };
  }

  const baseLang = String(lang).split('-')[0].toLowerCase();
  const cfg = getSpeechLangConfig(baseLang);
  if (!cfg.sarvam) {
    return { ok: false, provider: 'sarvam', errorCode: 'LANGUAGE_UNSUPPORTED', message: `Sarvam does not support ${baseLang}` };
  }

  try {
    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const formData = new FormData();
    formData.append('file', new Blob([buffer], { type: 'audio/webm' }), 'audio.webm');
    formData.append('language_code', cfg.bcp47);
    formData.append('model', 'saarika:v2');

    const res = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY,
      },
      body: formData,
    });

    if (!res.ok) {
      throw new Error(`Sarvam HTTP ${res.status}`);
    }

    const json = await res.json();
    const transcript = json?.transcript || '';
    if (!transcript) {
      return { ok: false, provider: 'sarvam', errorCode: 'EMPTY_TRANSCRIPT', message: 'No speech recognized by Sarvam AI.' };
    }

    return { ok: true, provider: 'sarvam', transcript };
  } catch (err) {
    return { ok: false, provider: 'sarvam', errorCode: 'PROVIDER_ERROR', message: err.message };
  }
}
