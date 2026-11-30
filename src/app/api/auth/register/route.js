import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import {
  hashPassword,
  normalizePhone,
  setSessionCookie,
  sanitizeUser,
  assertSameOrigin,
} from '@/lib/auth.js';
import { checkRateLimit } from '@/lib/rateLimit.js';
import { resolveLangCode } from '@/i18n/index.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Invalid request origin' }, { status: 403 });
    }

    const rate = checkRateLimit(request, 'auth:register', 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many registration attempts. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const {
      name,
      phone,
      password,
      role = 'WORKER',
      language = 'hi',
      trade = null,
      firmName = null,
      upiId = null,
      email = null,
      worksiteName = null,
    } = body;

    if (!name || !String(name).trim() || !phone || !String(phone).trim() || !password) {
      return NextResponse.json(
        { success: false, error: 'Name, mobile number, and password are required.' },
        { status: 400 }
      );
    }

    if (String(password).length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    const normalizedRole = String(role).toUpperCase();
    if (!['WORKER', 'CONTRACTOR'].includes(normalizedRole)) {
      return NextResponse.json(
        { success: false, error: 'Role must be WORKER or CONTRACTOR.' },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizePhone(phone);
    if (normalizedPhone.replace(/[^\d]/g, '').length < 10) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
    if (existing) {
      return NextResponse.json(
        { success: false, error: 'An account with this mobile number already exists.' },
        { status: 409 }
      );
    }

    const resolvedLang = resolveLangCode(language);
    const passwordHash = hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name: String(name).trim(),
        phone: normalizedPhone,
        email: email ? String(email).trim() : null,
        passwordHash,
        role: normalizedRole,
        language: resolvedLang,
        trade: trade ? String(trade).trim() : null,
        firmName: firmName ? String(firmName).trim() : null,
        upiId: upiId ? String(upiId).trim() : null,
        languagePreference: {
          create: {
            language: resolvedLang,
          },
        },
      },
      include: { languagePreference: true },
    });

    if (normalizedRole === 'CONTRACTOR' && worksiteName && String(worksiteName).trim()) {
      await prisma.worksite.create({
        data: {
          name: String(worksiteName).trim(),
          contractorId: user.id,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        entityType: 'User',
        entityId: user.id,
        action: 'REGISTER',
        actorId: user.id,
        actorRole: user.role,
        newData: JSON.stringify({ role: user.role, language: resolvedLang }),
      },
    });

    const response = NextResponse.json(
      { success: true, user: sanitizeUser(user) },
      { status: 201 }
    );
    return setSessionCookie(response, user, request);
  } catch (err) {
    return safeServerError(err, 'auth/register');
  }
}
