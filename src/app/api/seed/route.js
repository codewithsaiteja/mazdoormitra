import { NextResponse } from 'next/server';
import { resetAndSeedDatabase } from '@/lib/seed.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

/**
 * Development-only seed endpoint.
 * Strictly disabled in production or when ALLOW_DEV_SEED is not "true".
 */
export async function POST() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEV_SEED !== 'true') {
    return NextResponse.json(
      { success: false, error: 'Development seeding is disabled in production.' },
      { status: 403 }
    );
  }

  try {
    await resetAndSeedDatabase();
    return NextResponse.json({
      success: true,
      message: 'Development test database seeded.',
    });
  } catch (error) {
    return safeServerError(error, 'seed');
  }
}
