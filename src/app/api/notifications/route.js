import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma.js';
import { requireAuth, assertSameOrigin } from '@/lib/auth.js';
import { getNotificationChannelStatus } from '@/services/notifications/notificationService.js';
import { safeServerError } from '@/lib/apiError.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const notifications = await prisma.notification.findMany({
      where: { recipientId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return NextResponse.json({
      success: true,
      data: notifications,
      channels: getNotificationChannelStatus(),
    });
  } catch (error) {
    return safeServerError(error, 'notifications');
  }
}

export async function PATCH(request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
  }

  const auth = await requireAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const { id, status = 'READ' } = body;

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Notification not found' }, { status: 404 });
    }
    if (existing.recipientId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { status: status === 'READ' ? 'READ' : 'DELIVERED' },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return safeServerError(error, 'notifications');
  }
}
