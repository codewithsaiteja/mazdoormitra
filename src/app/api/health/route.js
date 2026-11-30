import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { isGrokConfigured } from '@/services/grokService.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      status: 'healthy',
      database: 'connected',
      aiConfigured: isGrokConfigured(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: 'unhealthy',
        database: 'disconnected',
      },
      { status: 503 }
    );
  }
}
