import { NextResponse } from 'next/server';
import { clearSessionCookie, assertSameOrigin } from '@/lib/auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Invalid request origin' }, { status: 403 });
  }
  const response = NextResponse.json({ success: true });
  return clearSessionCookie(response, request);
}
