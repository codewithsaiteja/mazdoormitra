import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const where = auth.user.role === 'CONTRACTOR' ? { contractorId: auth.user.id } : {};
  const worksites = await prisma.worksite.findMany({
    where,
    include: {
      contractor: { select: { id: true, name: true, firmName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: worksites });
}

export async function POST(request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
  }
  const auth = await requireAuth(request, ['CONTRACTOR']);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  try {
    const body = await request.json();
    const { name, location = null } = body;
    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, error: 'Worksite name is required' }, { status: 400 });
    }

    const site = await prisma.worksite.create({
      data: {
        name: String(name).trim(),
        location: location ? String(location).trim() : null,
        contractorId: auth.user.id,
      },
    });

    return NextResponse.json({ success: true, data: site }, { status: 201 });
  } catch (err) {
    return safeServerError(err, 'worksites');
  }
}
