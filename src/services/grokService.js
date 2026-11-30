/**
 * Server-Side Grok (xAI) / Groq Cloud Unified Adapter (Chat NLU + STT + TTS)
 * Reads XAI_API_KEY, GROK_API_KEY, or GROQ_API_KEY strictly on the server.
 * Automatically routes `xai-*` keys to api.x.ai/v1 and `gsk_*` keys to api.groq.com/openai/v1.
 */

import { getLanguageMeta, resolveLangCode } from '../i18n/index.js';

const XAI_BASE_URL = 'https://api.x.ai/v1';
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

export function getGrokApiKey() {
  const key = process.env.XAI_API_KEY || process.env.GROK_API_KEY || process.env.GROQ_API_KEY || '';
  const trimmed = String(key).trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isGrokConfigured() {
  return Boolean(getGrokApiKey());
}

export function isOfficialXaiConfigured() {
  const key = String(process.env.XAI_API_KEY || '').trim();
  return key.length > 0;
}

export function detectGrokFlavor(apiKey = getGrokApiKey()) {
  if (!apiKey) return 'xai';
  if (apiKey.startsWith('gsk_')) return 'groq';
  return 'xai';
}

export function getGrokConfig() {
  const apiKey = getGrokApiKey();
  const flavor = detectGrokFlavor(apiKey);
  const customBase = process.env.XAI_BASE_URL || '';
  const defaultBase = flavor === 'groq' ? GROQ_BASE_URL : XAI_BASE_URL;
  const defaultChatModel = flavor === 'groq' ? 'openai/gpt-oss-120b' : 'grok-3-mini';
  const defaultSttModel = flavor === 'groq' ? 'whisper-large-v3-turbo' : 'grok-voice-transcribe-2.0';

  const envChat = process.env.XAI_MODEL || process.env.GROK_MODEL || '';
  const envStt = process.env.GROK_STT_MODEL || '';
  const usableChat =
    flavor === 'groq' && envChat.startsWith('grok-') ? defaultChatModel : envChat || defaultChatModel;
  const usableStt =
    flavor === 'groq' && envStt.startsWith('grok-') ? defaultSttModel : envStt || defaultSttModel;

  return {
    configured: Boolean(apiKey),
    xaiConfigured: isOfficialXaiConfigured(),
    flavor,
    baseUrl: (customBase || defaultBase).replace(/\/$/, ''),
    chatModel: usableChat,
    sttModel: usableStt,
    ttsVoice: process.env.GROK_TTS_VOICE || 'ara',
  };
}

function parseDataUrlAudio(audioBase64) {
  let mimeType = 'audio/webm';
  let rawBase64 = audioBase64;
  if (audioBase64.startsWith('data:')) {
    const commaIdx = audioBase64.indexOf(',');
    if (commaIdx !== -1) {
      const header = audioBase64.slice(5, commaIdx);
      const semiIdx = header.indexOf(';');
      if (semiIdx !== -1) {
        mimeType = header.slice(0, semiIdx) || mimeType;
      } else if (header) {
        mimeType = header;
      }
      rawBase64 = audioBase64.slice(commaIdx + 1);
    }
  }
  const extMap = {
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
  };
  const ext = extMap[mimeType.toLowerCase()] || 'webm';
  return { mimeType, ext, buffer: Buffer.from(rawBase64, 'base64') };
}

function mapToIsoLang(lang = 'auto') {
  if (!lang || lang === 'auto') return 'auto';
  const base = String(lang).split('-')[0].toLowerCase();
  const supported = new Set([
    'en', 'hi', 'te', 'ta', 'mr', 'bn', 'gu', 'kn', 'ml', 'pa', 'ur',
  ]);
  if (base === 'bho' || base === 'hne' || base === 'hinglish') return 'hi';
  return supported.has(base) ? base : 'auto';
}

function estimateSttConfidence(json) {
  if (typeof json?.confidence === 'number') {
    return Math.max(0, Math.min(1, json.confidence));
  }
  const segments = Array.isArray(json?.segments) ? json.segments : [];
  if (segments.length > 0) {
    let total = 0;
    let counted = 0;
    for (const seg of segments) {
      if (typeof seg.confidence === 'number') {
        total += seg.confidence;
        counted++;
      } else if (typeof seg.avg_logprob === 'number') {
        const prob = Math.exp(Math.max(-5, Math.min(0, seg.avg_logprob)));
        const speechFactor = typeof seg.no_speech_prob === 'number' ? 1 - seg.no_speech_prob : 1;
        total += prob * speechFactor;
        counted++;
      }
    }
    if (counted > 0) {
      return Math.max(0, Math.min(1, total / counted));
    }
  }
  const text = (json?.text || json?.transcript || '').trim();
  return text.length >= 2 ? 0.91 : 0.4;
}

/**
 * Transcribes Base64 audio using xAI Grok STT (`/v1/stt`) or Groq Whisper (`/audio/transcriptions`).
 */
export async function transcribeWithGrok({ audioBase64, lang = 'auto', timeoutMs = 12000 }) {
  const apiKey = getGrokApiKey();
  if (!apiKey) {
    return { ok: false, provider: 'grok-stt', errorCode: 'API_KEY_MISSING', message: 'XAI_API_KEY / GROK_API_KEY not configured.' };
  }

  const cfg = getGrokConfig();
  const { mimeType, ext, buffer } = parseDataUrlAudio(audioBase64);
  const attempts =
    cfg.flavor === 'groq'
      ? [
          { path: '/audio/transcriptions', model: cfg.sttModel },
          { path: '/audio/transcriptions', model: 'whisper-large-v3' },
        ]
      : [
          { path: '/stt', model: cfg.sttModel },
          { path: '/audio/transcriptions', model: 'grok-stt' },
        ];

  let lastError = 'Speech transcription failed';
  for (const attempt of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const formData = new FormData();
      formData.append('file', new Blob([buffer], { type: mimeType }), `recording.${ext}`);
      formData.append('model', attempt.model);
      const isoLang = mapToIsoLang(lang);
      if (isoLang !== 'auto') {
        formData.append('language', isoLang);
      }
      formData.append('response_format', 'verbose_json');
      if (cfg.flavor === 'groq') {
        formData.append('prompt', 'Indian construction worker code-mixed Hinglish, Hindi, Telugu, Marathi, Tamil: dihadi, kharchi, peshgi, thekedar, seth, OT, baaki, saat sau, dedh sau.');
      }

      const res = await fetch(`${cfg.baseUrl}${attempt.path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastError = `STT HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 180)}` : ''}`;
        if (res.status === 401 || res.status === 403) break;
        continue;
      }

      const json = await res.json();
      const transcript = (json?.text || json?.transcript || '').trim();
      if (!transcript) {
        return { ok: false, provider: `${cfg.flavor}-stt`, errorCode: 'EMPTY_TRANSCRIPT', message: 'No speech detected in audio.' };
      }

      return {
        ok: true,
        provider: `${cfg.flavor}-stt`,
        model: attempt.model,
        transcript,
        detectedLanguage: json?.language || isoLang,
        confidence: estimateSttConfidence(json),
      };
    } catch (err) {
      lastError = err.name === 'AbortError' ? `STT timeout after ${timeoutMs}ms` : err.message;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, provider: `${cfg.flavor}-stt`, errorCode: 'PROVIDER_ERROR', message: lastError };
}

/**
 * Synthesizes natural multilingual speech via xAI Grok TTS (`POST /v1/tts`).
 * When using a Groq (`gsk_`) key, returns cleanly to let browser Indic TTS handle multilingual voices.
 */
export async function synthesizeWithGrok({ text, lang = 'auto', voiceId = null, timeoutMs = 10000 }) {
  const apiKey = getGrokApiKey();
  if (!apiKey) {
    return { ok: false, provider: 'grok-tts', errorCode: 'API_KEY_MISSING', message: 'XAI_API_KEY / GROK_API_KEY not configured.' };
  }
  if (!text || !String(text).trim()) {
    return { ok: false, provider: 'grok-tts', errorCode: 'EMPTY_TEXT', message: 'Text is required.' };
  }

  const cfg = getGrokConfig();
  if (cfg.flavor !== 'xai') {
    return {
      ok: false,
      provider: 'groq',
      errorCode: 'USE_BROWSER_INDIC_TTS',
      message: 'Using local Indic Web Speech TTS alongside Groq STT/NLU.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cfg.baseUrl}/tts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: String(text).slice(0, 2000),
        voice_id: voiceId || cfg.ttsVoice,
        language: mapToIsoLang(lang) || 'auto',
        text_normalization: true,
        output_format: {
          codec: 'mp3',
          sample_rate: 24000,
          bit_rate: 128000,
        },
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      return {
        ok: false,
        provider: 'grok-tts',
        errorCode: `HTTP_${res.status}`,
        message: `Grok TTS HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 160)}` : ''}`,
      };
    }

    const arrayBuf = await res.arrayBuffer();
    const audioBase64 = Buffer.from(arrayBuf).toString('base64');
    return {
      ok: true,
      provider: 'grok-tts',
      mimeType: 'audio/mpeg',
      audioDataUrl: `data:audio/mpeg;base64,${audioBase64}`,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'grok-tts',
      errorCode: 'PROVIDER_ERROR',
      message: err.name === 'AbortError' ? `Grok TTS timeout after ${timeoutMs}ms` : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Queries xAI Grok or Groq Cloud Chat Completions for code-mixed Indian labour NLU & response generation.
 */
export async function queryGrokStructured({
  message,
  sessionContext = {},
  conversationHistory = [],
  lang = 'en',
  strictLanguage = true,
  registeredContractors = [],
  ledgerData = {},
  timeoutMs = 7500,
}) {
  const apiKey = getGrokApiKey();
  if (!apiKey) {
    return {
      ok: false,
      errorCode: 'AI_KEY_MISSING',
      error: 'XAI_API_KEY / GROK_API_KEY not configured',
    };
  }

  const cfg = getGrokConfig();
  const resolvedLang = resolveLangCode(lang);
  const langMeta = getLanguageMeta(resolvedLang);
  const selectedLanguageName = langMeta.name || 'English';
  const contractorNames = registeredContractors.map((c) => c.name).filter(Boolean).join(', ') || 'None';
  const candidateModels =
    cfg.flavor === 'groq'
      ? Array.from(
          new Set(
            [
              cfg.chatModel,
              'openai/gpt-oss-120b',
              'openai/gpt-oss-20b',
              'qwen/qwen3.8-27b',
              'llama-3.3-70b-versatile',
            ].filter(Boolean)
          )
        )
      : Array.from(new Set([cfg.chatModel, 'grok-3-mini', 'grok-3-fast', 'grok-4.7'].filter(Boolean)));

  const languagePolicyPrompt = `You are MazdoorMitra, a multilingual wage protection assistant for Indian daily-wage workers. Always communicate in the user's selected language. The currently selected language is ${selectedLanguageName} (${langMeta.nativeName}, code: ${resolvedLang}). Use natural, simple and respectful language. Ask questions in that language. Never switch to English unless explicitly requested.`;

  const systemPrompt = `${languagePolicyPrompt}

You help masons, helpers, painters, electricians, and plumbers log shifts, check balances, understand calculations, and generate wage bills.
Understand regional terminology:
- dihadi / haziri / roj / kooli / rojandari = daily wage (dailyRateInr)
- kharchi / peshgi / uchal / munpanam = cash advance taken (advanceInr)
- thekedar / seth / malik / mestri / contractor = contractorName
- OT / extra = overtime (overtimeHours or overtimeInr)
- hafta / baaki / bakaya / hisaab = pending balance
- Vernacular numbers: saat sau=700, dedh sau=150, dhai sau=250, paanch sau=500, aath sau=800, saade saat sau=750, hazaar=1000, etc.

Registered contractors: [${contractorNames}]
Active stage: ${sessionContext.stage || 'IDLE'}
Existing draft: ${JSON.stringify(sessionContext.draftLog || {})}
Strict Selected Language Mode: ${strictLanguage ? `ENFORCED (${selectedLanguageName})` : 'AUTO'}
Worker ledger summary: totalBalance=₹${ledgerData.totalBalance ?? 0}

Return STRICT JSON ONLY with keys:
{
  "intent": "RECORD_WORKDAY" | "PROVIDE_DETAILS" | "CONFIRM_AND_SUBMIT" | "CORRECT_RECORD" | "CHECK_BALANCE" | "GENERATE_BILL" | "GET_HISTORY" | "DOWNLOAD_PDF" | "EXPLAIN_CALCULATION",
  "detectedLanguageBlend": "en" | "hi" | "te" | "ta" | "mr" | "bn" | "ur" | "hinglish" | "bhojpuri" | "telugu-english" | "marathi-hindi" | "tamil-english",
  "contractorName": string | null,
  "site": string | null,
  "hours": number | null,
  "overtimeHours": number | null,
  "dailyRateInr": number | null,
  "overtimeInr": number | null,
  "advanceInr": number | null,
  "correctionField": "dailyRateInr" | "overtimeInr" | "advanceInr" | "hours" | "overtimeHours" | "contractorName" | null,
  "confidence": number,
  "lowConfidenceFields": string[],
  "replyInSelectedLanguage": string,
  "replyInUserBlend": string
}

Rules:
1. Never compute or invent final rupee balances differently from daily + overtime - advance; extract exact spoken numbers.
2. ALWAYS write "replyInSelectedLanguage" strictly in ${selectedLanguageName} (${resolvedLang}). Never switch away from ${selectedLanguageName} even if the user sends numbers or contractor names in another script.
3. If asking for missing daily wage (dailyRateInr is null), keep "replyInSelectedLanguage" under 18 words in ${selectedLanguageName}.
4. Do NOT set confidence < 0.78 or populate lowConfidenceFields merely because dailyRateInr is omitted (that is a normal first turn — ask for daily wage cleanly). Only set confidence < 0.78 when digits are explicitly garbled, corrupted, or contradictory.`;

  const sanitizedHistory = Array.isArray(conversationHistory)
    ? conversationHistory
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim())
        .slice(-6)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 600) }))
    : [];

  let lastError = 'AI chat request failed';
  for (const model of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: 0.1,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              ...sanitizedHistory,
              { role: 'user', content: message },
            ],
          }),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          lastError = `AI HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`;
          if (response.status === 401 || response.status === 403) {
            return { ok: false, errorCode: `HTTP_${response.status}`, error: lastError };
          }
          if ((response.status === 429 || response.status >= 500) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          break;
        }

        const data = await response.json();
        const rawContent = data?.choices?.[0]?.message?.content;
        if (!rawContent) break;

        const cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        return {
          ok: true,
          flavor: cfg.flavor,
          model,
          parsed,
          selectedLanguage: resolvedLang,
        };
      } catch (err) {
        lastError = err.name === 'AbortError' ? `AI timeout after ${timeoutMs}ms` : err.message;
        if (attempt === 0 && err.name !== 'AbortError') {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return { ok: false, errorCode: 'PROVIDER_UNAVAILABLE', error: lastError };
}
