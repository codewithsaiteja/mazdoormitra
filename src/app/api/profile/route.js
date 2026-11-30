import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, sanitizeUser, assertSameOrigin } from '@/lib/auth.js';
import { resolveLangCode } from '@/i18n/index.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  return NextResponse.json({ success: true, user: auth.user });
}

export async function PATCH(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }
    const auth = await requireAuth(request);
    if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

    const body = await request.json();
    const updates = {};
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
    if (typeof body.trade === 'string') updates.trade = body.trade.trim() || null;
    if (typeof body.firmName === 'string') updates.firmName = body.firmName.trim() || null;
    if (typeof body.upiId === 'string') updates.upiId = body.upiId.trim() || null;
    if (typeof body.language === 'string' && body.language.trim()) {
      updates.language = resolveLangCode(body.language);
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: updates,
      include: { languagePreference: true },
    });

    if (updates.language) {
      await prisma.userLanguagePreference.upsert({
        where: { userId: auth.user.id },
        update: { language: updates.language },
        create: { userId: auth.user.id, language: updates.language },
      });
    }

    return NextResponse.json({ success: true, user: sanitizeUser(updated) });
  } catch (err) {
    return safeServerError(err, 'profile');
  }
}
