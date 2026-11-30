import { NextResponse } from 'next/server';
import { isSarvamConfigured } from '@/services/speech/sarvamProvider.js';
import { isBhashiniConfigured } from '@/services/speech/bhashiniProvider.js';
import { getGrokConfig } from '@/services/grokService.js';
import { SPEECH_LANGUAGE_CONFIG } from '@/services/speech/speechLanguageConfig.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const grok = getGrokConfig();
  const sarvamConfigured = isSarvamConfigured();
  const bhashiniConfigured = isBhashiniConfigured();
  const aiProvider = (process.env.AI_PROVIDER || 'auto').toLowerCase();

  let activeVoiceMode = 'browser';
  if (grok.configured) activeVoiceMode = 'grok';
  else if (sarvamConfigured) activeVoiceMode = 'sarvam';
  else if (bhashiniConfigured) activeVoiceMode = 'bhashini';

  return NextResponse.json({
    success: true,
    grokConfigured: grok.configured,
    xaiConfigured: grok.xaiConfigured,
    grokFlavor: grok.flavor,
    grokChatModel: grok.chatModel,
    grokSttModel: grok.sttModel,
    grokTtsVoice: grok.ttsVoice,
    sarvamConfigured,
    bhashiniConfigured,
    ollamaConfigured: aiProvider,
    activeVoiceMode,
    languages: SPEECH_LANGUAGE_CONFIG,
    statusMessage: grok.configured
      ? `Voice & AI (${grok.flavor.toUpperCase()}: ${grok.chatModel} + ${grok.sttModel}) active on server.`
      : sarvamConfigured || bhashiniConfigured
        ? 'External Indic Speech API configured on server.'
        : 'Add XAI_API_KEY (or GROK_API_KEY) on the server for Grok AI. Currently using deterministic NLU + Browser Web Speech fallback.',
  });
}
