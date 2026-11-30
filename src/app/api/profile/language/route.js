import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { getAuthenticatedUser, assertSameOrigin } from '@/lib/auth.js';
import { resolveLangCode } from '@/i18n/index.js';
import {
  DEFAULT_VOICE_PREFERENCES,
  VALID_VOICE_GENDERS,
  clampSpeechNumber,
} from '@/services/voice/voicePreferences.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({
        success: true,
        language: 'en',
        ...DEFAULT_VOICE_PREFERENCES,
      });
    }
    const lp = user.languagePreference || {};
    return NextResponse.json({
      success: true,
      language: resolveLangCode(lp.language || user.language || 'en'),
      dialect: lp.dialect || null,
      voiceGender: lp.voiceGender || DEFAULT_VOICE_PREFERENCES.voiceGender,
      speechRate: lp.speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate,
      speechPitch: lp.speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch,
    });
  } catch (err) {
    return safeServerError(err, 'profile/language');
  }
}

export async function PATCH(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }
    const user = await getAuthenticatedUser(request);
    const body = await request.json();

    const hasLanguage = typeof body.language === 'string' && body.language.trim().length > 0;
    const resolved = hasLanguage
      ? resolveLangCode(body.language)
      : resolveLangCode(user?.languagePreference?.language || user?.language || 'en');

    const requestedGender = typeof body.voiceGender === 'string'
      ? body.voiceGender.trim().toLowerCase()
      : null;
    const validGender = requestedGender && VALID_VOICE_GENDERS.includes(requestedGender)
      ? requestedGender
      : undefined;

    const speechRate = body.speechRate !== undefined
      ? clampSpeechNumber(body.speechRate, DEFAULT_VOICE_PREFERENCES.speechRate, 0.7, 1.4)
      : undefined;

    const speechPitch = body.speechPitch !== undefined
      ? clampSpeechNumber(body.speechPitch, DEFAULT_VOICE_PREFERENCES.speechPitch, 0.7, 1.3)
      : undefined;

    if (user) {
      if (hasLanguage) {
        await prisma.user.update({
          where: { id: user.id },
          data: { language: resolved },
        });
      }

      const updateFields = { language: resolved };
      if (body.dialect !== undefined) updateFields.dialect = body.dialect || null;
      if (validGender !== undefined) updateFields.voiceGender = validGender;
      if (speechRate !== undefined) updateFields.speechRate = speechRate;
      if (speechPitch !== undefined) updateFields.speechPitch = speechPitch;

      const savedPref = await prisma.userLanguagePreference.upsert({
        where: { userId: user.id },
        update: updateFields,
        create: {
          userId: user.id,
          language: resolved,
          dialect: body.dialect || null,
          voiceGender: validGender ?? DEFAULT_VOICE_PREFERENCES.voiceGender,
          speechRate: speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate,
          speechPitch: speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch,
        },
      });

      return NextResponse.json({
        success: true,
        language: resolved,
        dialect: savedPref.dialect,
        voiceGender: savedPref.voiceGender || DEFAULT_VOICE_PREFERENCES.voiceGender,
        speechRate: savedPref.speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate,
        speechPitch: savedPref.speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch,
      });
    }

    return NextResponse.json({
      success: true,
      language: resolved,
      voiceGender: validGender ?? DEFAULT_VOICE_PREFERENCES.voiceGender,
      speechRate: speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate,
      speechPitch: speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch,
    });
  } catch (err) {
    return safeServerError(err, 'profile/language');
  }
}
