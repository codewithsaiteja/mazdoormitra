/**
 * Server-Side Bhashini (ULCA / Dhruva) Adapter
 * Credentials (BHASHINI_USER_ID, BHASHINI_API_KEY) remain strictly on the server.
 */

import { getSpeechLangConfig } from './speechLanguageConfig.js';

export function isBhashiniConfigured() {
  return Boolean(process.env.BHASHINI_USER_ID && process.env.BHASHINI_API_KEY);
}

/**
 * Transcribes Base64 audio via Bhashini Pipeline Inference API
 */
export async function transcribeWithBhashini({ audioBase64, lang = 'hi' }) {
  if (!isBhashiniConfigured()) {
    return {
      ok: false,
      provider: 'bhashini',
      errorCode: 'API_KEY_MISSING',
      message: 'BHASHINI_USER_ID / BHASHINI_API_KEY not configured on server.',
    };
  }

  const baseLang = String(lang).split('-')[0].toLowerCase();
  const cfg = getSpeechLangConfig(baseLang);
  if (!cfg.bhashini) {
    return { ok: false, provider: 'bhashini', errorCode: 'LANGUAGE_UNSUPPORTED', message: `Bhashini does not support ${baseLang}` };
  }

  const inferenceUrl = process.env.BHASHINI_INFERENCE_URL || 'https://dhruva-api.bhashini.gov.in/services/inference/pipeline';

  try {
    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const res = await fetch(inferenceUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        userID: process.env.BHASHINI_USER_ID,
        ulcaApiKey: process.env.BHASHINI_API_KEY,
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: 'asr',
            config: {
              language: { sourceLanguage: baseLang },
              audioFormat: 'webm',
              samplingRate: 16000,
            },
          },
        ],
        inputData: {
          audio: [{ audioContent: cleanBase64 }],
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Bhashini HTTP ${res.status}`);
    }

    const json = await res.json();
    const transcript = json?.pipelineResponse?.[0]?.output?.[0]?.source || '';
    if (!transcript) {
      return { ok: false, provider: 'bhashini', errorCode: 'EMPTY_TRANSCRIPT', message: 'No speech recognized by Bhashini.' };
    }

    return { ok: true, provider: 'bhashini', transcript };
  } catch (err) {
    return { ok: false, provider: 'bhashini', errorCode: 'PROVIDER_ERROR', message: err.message };
  }
}
