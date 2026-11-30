import { NextResponse } from 'next/server';

/**
 * Logs full error details server-side while preventing internal error/stack leaks to API clients.
 */
export function safeServerError(err, context = 'API') {
  console.error(`[${context}]`, err);
  const isProd = process.env.NODE_ENV === 'production';
  return NextResponse.json(
    {
      success: false,
      error: isProd
        ? 'An unexpected server error occurred. Please try again.'
        : err?.message || 'Internal server error',
    },
    { status: 500 }
  );
}
