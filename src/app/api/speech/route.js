import { NextResponse } from 'next/server';
import { transcribeWithSarvam, isSarvamConfigured } from '@/services/speech/sarvamProvider.js';
import { transcribeWithBhashini, isBhashiniConfigured } from '@/services/speech/bhashiniProvider.js';
import { transcribeWithGrok, isGrokConfigured } from '@/services/grokService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const { audioBase64, lang = 'auto' } = body;

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return NextResponse.json({ success: false, error: 'audioBase64 payload is required' }, { status: 400 });
    }

    if (audioBase64.length > 8_000_000) {
      return NextResponse.json({ success: false, error: 'Audio payload exceeds 8MB limit' }, { status: 413 });
    }

    const errors = [];

    if (isGrokConfigured()) {
      const grokRes = await transcribeWithGrok({ audioBase64, lang });
      if (grokRes.ok) {
        return NextResponse.json({
          success: true,
          provider: 'grok-stt',
          model: grokRes.model,
          transcript: grokRes.transcript,
          detectedLanguage: grokRes.detectedLanguage,
          confidence: grokRes.confidence,
        });
      }
      errors.push(grokRes.message);
    }

    if (isSarvamConfigured()) {
      const sarvamRes = await transcribeWithSarvam({ audioBase64, lang });
      if (sarvamRes.ok) {
        return NextResponse.json({
          success: true,
          provider: 'sarvam',
          transcript: sarvamRes.transcript,
          confidence: 0.9,
        });
      }
      errors.push(sarvamRes.message);
    }

    if (isBhashiniConfigured()) {
      const bhashiniRes = await transcribeWithBhashini({ audioBase64, lang });
      if (bhashiniRes.ok) {
        return NextResponse.json({
          success: true,
          provider: 'bhashini',
          transcript: bhashiniRes.transcript,
          confidence: 0.88,
        });
      }
      errors.push(bhashiniRes.message);
    }

    return NextResponse.json(
      {
        success: false,
        error: 'INDIC_SPEECH_API_UNCONFIGURED',
        message:
          errors.length > 0
            ? `Speech provider error: ${errors.join('; ')}`
            : 'No Grok, Sarvam, or Bhashini API keys configured on server. Browser speech fallback active.',
      },
      { status: 503 }
    );
  } catch (err) {
    return safeServerError(err, 'speech');
  }
}
