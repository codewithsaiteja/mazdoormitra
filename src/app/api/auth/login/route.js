import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import {
  normalizePhone,
  verifyPassword,
  setSessionCookie,
  sanitizeUser,
  assertSameOrigin,
} from '@/lib/auth.js';
import { checkRateLimit } from '@/lib/rateLimit.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid request origin' }, { status: 403 });
    }

    const rate = checkRateLimit(request, 'auth:login', 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many login attempts. Please wait a minute.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const { phone, password } = body;

    if (!phone || !password) {
      return NextResponse.json(
        { success: false, error: 'Mobile number and password are required.' },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizePhone(phone);
    const digitsOnly = String(phone).replace(/[^\d]/g, '');

    // Look up by normalized phone or raw phone
    let user = await prisma.user.findUnique({
      where: { phone: normalizedPhone },
      include: { languagePreference: true },
    });

    if (!user && digitsOnly.length >= 10) {
      const candidates = await prisma.user.findMany({
        include: { languagePreference: true },
      });
      user = candidates.find(
        (u) => u.phone.replace(/[^\d]/g, '').endsWith(digitsOnly.slice(-10))
      );
    }

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { success: false, error: 'Invalid mobile number or password.' },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { success: false, error: 'Account is disabled.' },
        { status: 403 }
      );
    }

    const response = NextResponse.json({
      success: true,
      user: sanitizeUser(user),
    });
    return setSessionCookie(response, user, request);
  } catch (err) {
    return safeServerError(err, 'auth/login');
  }
}
