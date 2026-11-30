/**
 * BCP-47 Language & Speech Provider Support Matrix
 * Explicitly distinguishes Browser Web Speech, Sarvam AI, and Bhashini coverage.
 */

export const SPEECH_LANGUAGE_CONFIG = {
  en: { bcp47: 'en-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  hi: { bcp47: 'hi-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  te: { bcp47: 'te-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  ta: { bcp47: 'ta-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  bn: { bcp47: 'bn-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  mr: { bcp47: 'mr-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  gu: { bcp47: 'gu-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  kn: { bcp47: 'kn-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  ml: { bcp47: 'ml-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  pa: { bcp47: 'pa-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: true, bhashini: true },
  or: { bcp47: 'or-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: true, bhashini: true },
  as: { bcp47: 'as-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  ur: { bcp47: 'ur-IN', browserSttLikely: true, browserTtsLikely: true, sarvam: false, bhashini: true },
  ne: { bcp47: 'ne-IN', browserSttLikely: true, browserTtsLikely: false, sarvam: false, bhashini: true },
  sa: { bcp47: 'sa-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  kok: { bcp47: 'kok-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  mai: { bcp47: 'mai-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  doi: { bcp47: 'doi-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  brx: { bcp47: 'brx-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  mni: { bcp47: 'mni-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  sat: { bcp47: 'sat-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  ks: { bcp47: 'ks-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
  sd: { bcp47: 'sd-IN', browserSttLikely: false, browserTtsLikely: false, sarvam: false, bhashini: true },
};

export function getSpeechLangConfig(langCode) {
  const base = String(langCode || 'en').split('-')[0].toLowerCase();
  return SPEECH_LANGUAGE_CONFIG[base] || SPEECH_LANGUAGE_CONFIG.en;
}
