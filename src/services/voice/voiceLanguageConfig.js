/**
 * Voice & Speech Language Configuration
 * Maps supported application languages to BCP-47 tags, fallback locales,
 * and honest heuristic voice-gender classification from Web Speech API metadata.
 */

import { SPEECH_LANGUAGE_CONFIG, getSpeechLangConfig } from '../speech/speechLanguageConfig.js';

export { SPEECH_LANGUAGE_CONFIG, getSpeechLangConfig };

export const VOICE_LOCALE_FALLBACKS = {
  en: ['en-IN', 'en-GB', 'en-US', 'en'],
  hi: ['hi-IN', 'hi'],
  te: ['te-IN', 'te'],
  ta: ['ta-IN', 'ta-SG', 'ta-LK', 'ta'],
  bn: ['bn-IN', 'bn-BD', 'bn'],
  mr: ['mr-IN', 'mr'],
  gu: ['gu-IN', 'gu'],
  kn: ['kn-IN', 'kn'],
  ml: ['ml-IN', 'ml'],
  pa: ['pa-IN', 'pa-Guru-IN', 'pa'],
  or: ['or-IN', 'or'],
  as: ['as-IN', 'as'],
  ur: ['ur-IN', 'ur-PK', 'ur'],
  ne: ['ne-NP', 'ne-IN', 'ne'],
};

const FEMALE_NAME_HINTS = [
  'female',
  'woman',
  'girl',
  'swara',
  'heera',
  'kalpana',
  'neerja',
  'shruti',
  'mohini',
  'lekha',
  'veena',
  'aditi',
  'raveena',
  'kajal',
  'ananya',
  'divya',
  'priya',
  'kavya',
  'meera',
  'vani',
  'valluvar-f',
  'pallavi',
  'dhwani',
  'tanisha',
  'sapna',
  'uzma',
  'gul',
  'samantha',
  'zira',
  'aria',
  'jenny',
  'libby',
  'sonia',
];

const MALE_NAME_HINTS = [
  'male',
  'man',
  'boy',
  'madhur',
  'prabhat',
  'ravi',
  'hemant',
  'rishi',
  'arjun',
  'dev',
  'mohan',
  'niranjan',
  'aarav',
  'valluvar',
  'bashkar',
  'salman',
  'asad',
  'david',
  'mark',
  'ryan',
  'george',
  'daniel',
  'alex',
];

export function getVoiceLocaleCandidates(langCode) {
  const base = String(langCode || 'en').split('-')[0].toLowerCase();
  const cfg = getSpeechLangConfig(base);
  const custom = VOICE_LOCALE_FALLBACKS[base] || [cfg.bcp47, base];
  return Array.from(new Set(custom.map((c) => c.toLowerCase())));
}

/**
 * Classifies gender from SpeechSynthesisVoice metadata without inventing gender
 * when neither voice name nor URI includes a clear indicator.
 * @returns {'female' | 'male' | 'unknown'}
 */
export function classifyVoiceGender(voice) {
  if (!voice) return 'unknown';
  if (voice.gender === 'female' || voice.gender === 'male') {
    return voice.gender;
  }
  const haystack = `${voice.name || ''} ${voice.voiceURI || ''}`.toLowerCase();
  if (!haystack.trim()) return 'unknown';

  const hasToken = (token) => {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i').test(haystack);
  };

  if (FEMALE_NAME_HINTS.some(hasToken)) return 'female';
  if (MALE_NAME_HINTS.some(hasToken)) return 'male';
  return 'unknown';
}
