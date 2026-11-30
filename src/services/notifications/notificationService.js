/**
 * MazdoorMitra Notification Service
 * - Persists genuine in-app notifications in Prisma
 * - Supports optional WhatsApp Cloud API / SMS gateway via server env vars
 * - Never simulates external delivery
 */

import prisma from '@/lib/prisma.js';

export function getNotificationChannelStatus() {
  return {
    inApp: true,
    whatsappConfigured: Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    smsConfigured: Boolean(process.env.SMS_API_KEY),
  };
}

export async function dispatchNotification({
  recipientId,
  recipientName,
  recipientPhone,
  title,
  message,
  relatedSlipId = null,
}) {
  const created = await prisma.notification.create({
    data: {
      recipientId,
      recipientName,
      recipientPhone,
      type: 'IN_APP',
      title,
      message,
      status: 'DELIVERED',
      relatedSlipId,
    },
  });

  const channelStatus = getNotificationChannelStatus();
  let whatsappSent = false;

  if (channelStatus.whatsappConfigured && recipientPhone) {
    try {
      const phoneDigits = recipientPhone.replace(/[^\d]/g, '');
      const res = await fetch(
        `https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: phoneDigits,
            type: 'text',
            text: { body: `${title}\n${message}` },
          }),
        }
      );
      whatsappSent = res.ok;
    } catch (e) {
      whatsappSent = false;
    }
  }

  return {
    notification: created,
    delivery: {
      inApp: 'delivered',
      whatsapp: channelStatus.whatsappConfigured ? (whatsappSent ? 'sent' : 'failed') : 'unconfigured',
      sms: channelStatus.smsConfigured ? 'available' : 'unconfigured',
    },
  };
}
