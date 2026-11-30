import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import prisma from './prisma.js';
import { normalizePhone, hashPassword, verifyPassword } from './password.js';

export { normalizePhone, hashPassword, verifyPassword };
export const SESSION_COOKIE_NAME = 'mm_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

let runtimeFallbackWarned = false;

function getAuthSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  if (!globalThis.__mmRuntimeAuthSecret) {
    globalThis.__mmRuntimeAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  if (process.env.NODE_ENV === 'production' && !runtimeFallbackWarned) {
    runtimeFallbackWarned = true;
    console.warn(
      '[auth] AUTH_SECRET is not set; using auto-generated process session secret. Set AUTH_SECRET in .env for persistent multi-instance sessions.'
    );
  }
  return globalThis.__mmRuntimeAuthSecret;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padLen = (4 - (str.length % 4)) % 4;
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(payload) {
  const secret = getAuthSecret();
  const data = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = base64UrlEncode(JSON.stringify(data));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  try {
    const secret = getAuthSecret();
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encoded)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch (e) {
    return null;
  }
}

function shouldUseSecureCookie(request = null) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  if (request) {
    const forwardedProto = request.headers?.get?.('x-forwarded-proto');
    if (forwardedProto) return forwardedProto.split(',')[0].trim() === 'https';
    if (request.nextUrl?.protocol) return request.nextUrl.protocol === 'https:';
    try {
      return new URL(request.url).protocol === 'https:';
    } catch (e) {}
  }
  return false;
}

export function setSessionCookie(response, user, request = null) {
  const token = signSessionToken({
    userId: user.id,
    role: user.role,
    name: user.name,
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(request),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response, request = null) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(request),
    path: '/',
    maxAge: 0,
  });
  return response;
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export function assertSameOrigin(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host');
  if (!origin || !host) return true;
  try {
    const originHost = new URL(origin).host;
    if (originHost === host) return true;
    if (process.env.NEXT_PUBLIC_APP_URL) {
      return originHost === new URL(process.env.NEXT_PUBLIC_APP_URL).host;
    }
    return false;
  } catch (e) {
    return false;
  }
}

export async function getAuthenticatedUser(request = null) {
  let token = null;
  if (request?.cookies?.get) {
    token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  }
  if (!token) {
    try {
      const cookieStore = cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch (e) {
      token = null;
    }
  }

  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload?.userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: { languagePreference: true },
  });

  if (!user || !user.isActive) return null;
  return sanitizeUser(user);
}

export async function requireAuth(request, allowedRoles = []) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in.',
    };
  }
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      status: 403,
      error: `Access denied for role ${user.role}.`,
    };
  }
  return { ok: true, user };
}
