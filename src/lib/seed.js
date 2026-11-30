import { PrismaClient } from '@prisma/client';
import { hashPassword } from './password.js';
import {
  DEMO_WORKER,
  DEMO_CONTRACTOR,
  DEMO_CONTRACTOR_2,
  SAMPLE_WORK_LOGS,
  SAMPLE_PAYMENTS,
  SAMPLE_ADVANCES,
  SAMPLE_NOTIFICATIONS,
} from './sampleData.js';

const prisma = new PrismaClient();

export async function seedSampleData() {
  const devPasswordHash = hashPassword('mazdoor123');

  console.log("Seeding sample accounts (Password: mazdoor123)...");
  for (const u of [DEMO_WORKER, DEMO_CONTRACTOR, DEMO_CONTRACTOR_2]) {
    await prisma.user.create({
      data: {
        ...u,
        passwordHash: devPasswordHash,
        languagePreference: { create: { language: u.language || 'hi' } },
      },
    });
  }

  await prisma.worksite.createMany({
    data: [
      { name: 'Sector 62 Tower C', location: 'Noida', contractorId: DEMO_CONTRACTOR.id },
      { name: 'Sector 62 Villa 4 Brickwork', location: 'Noida', contractorId: DEMO_CONTRACTOR.id },
      { name: 'Express Highway Commercial Complex', location: 'Gurugram', contractorId: DEMO_CONTRACTOR_2.id },
    ],
  });

  console.log("Seeding sample work logs...");
  const slipIdMap = {};
  for (const log of SAMPLE_WORK_LOGS) {
    const { verifications, ...logData } = log;
    const createdLog = await prisma.workLog.create({
      data: logData,
    });
    slipIdMap[log.slipId] = createdLog.id;

    if (verifications && verifications.length > 0) {
      for (const v of verifications) {
        await prisma.verification.create({
          data: {
            ...v,
            workLogId: createdLog.id,
          },
        });
      }
    }
  }

  console.log("Seeding sample advances...");
  for (const adv of SAMPLE_ADVANCES) {
    const { slipId, ...advData } = adv;
    await prisma.advance.create({
      data: {
        ...advData,
        workLogId: slipId ? (slipIdMap[slipId] || null) : null,
      },
    });
  }

  console.log("Seeding sample payments...");
  for (const p of SAMPLE_PAYMENTS) {
    await prisma.payment.create({ data: p });
  }

  console.log("Seeding sample in-app notifications...");
  for (const notif of SAMPLE_NOTIFICATIONS) {
    await prisma.notification.create({
      data: {
        ...notif,
        type: 'IN_APP',
      },
    });
  }

  console.log("Sample database initialized successfully!");
}

/**
 * Safely seeds sample data ONLY when the database has zero users.
 * Never deletes or overwrites existing records.
 */
export async function seedSampleDataIfEmpty() {
  try {
    const count = await prisma.user.count();
    if (count > 0) {
      return { seeded: false, existingUsers: count };
    }
    await seedSampleData();
    return { seeded: true, existingUsers: 0 };
  } finally {
    await prisma.$disconnect();
  }
}

export async function resetAndSeedDatabase() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to reset database in production mode.');
  }

  console.log("Cleaning existing database tables...");

  await prisma.auditLog.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.advance.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.workLog.deleteMany();
  await prisma.worksite.deleteMany();
  await prisma.userLanguagePreference.deleteMany();
  await prisma.user.deleteMany();

  await seedSampleData();
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  resetAndSeedDatabase()
    .catch((e) => {
      console.error("Seed error:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
