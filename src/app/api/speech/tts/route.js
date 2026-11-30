import { NextResponse } from 'next/server';
import { synthesizeWithGrok, isGrokConfigured } from '@/services/grokService.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const { text, lang = 'auto', voiceId = null, voiceGender = 'auto' } = body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ success: false, error: 'Text is required for speech synthesis.' }, { status: 400 });
    }

    if (!isGrokConfigured()) {
      return NextResponse.json({
        success: false,
        fallbackToBrowser: true,
        reason: 'GROK_API_KEY_NOT_SET',
      });
    }

    const res = await synthesizeWithGrok({ text: text.trim(), lang, voiceId, voiceGender });
    if (res.ok) {
      return NextResponse.json({
        success: true,
        provider: res.provider,
        mimeType: res.mimeType,
        audioDataUrl: res.audioDataUrl,
      });
    }

    return NextResponse.json({
      success: false,
      fallbackToBrowser: true,
      reason: res.errorCode || 'GROK_TTS_FAILED',
      message: res.message,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, fallbackToBrowser: true, error: err.message },
      { status: 200 }
    );
  }
}
