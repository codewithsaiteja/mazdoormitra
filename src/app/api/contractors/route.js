import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth } from '@/lib/auth.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const contractors = await prisma.user.findMany({
      where: { role: 'CONTRACTOR', isActive: true },
      select: {
        id: true,
        name: true,
        firmName: true,
        worksites: {
          select: { id: true, name: true, location: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ success: true, data: contractors });
  } catch (err) {
    return safeServerError(err, 'contractors');
  }
}
