import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }
    return NextResponse.json({ authenticated: true, user });
  } catch (err) {
    console.error('[auth/me]', err);
    return NextResponse.json({ authenticated: false, error: 'Authentication check failed.' }, { status: 500 });
  }
}
