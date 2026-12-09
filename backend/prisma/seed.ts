import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.PLATFORM_ADMIN_PASSWORD;

if (!email || !password || password.length < 12) {
  throw new Error('Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD of at least 12 characters.');
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const passwordHash = await hash(password!, 12);
    await prisma.user.upsert({
      where: { email: email! },
      create: {
        email: email!,
        name: 'Platform Administrator',
        passwordHash,
        isPlatformAdmin: true,
      },
      update: { isPlatformAdmin: true, disabledAt: null },
    });
    console.log(`Platform administrator is ready: ${email}`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
