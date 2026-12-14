import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();
const email = 'admin@smartmosque.local';
const password = 'MosqueAdmin@2026';
const slug = 'demo-mosque';

async function main() {
  await prisma.$transaction(async (tx) => {
    let mosque = await tx.mosque.findUnique({ where: { slug } });
    if (!mosque) {
      mosque = await tx.mosque.create({
        data: {
          slug,
          name: 'ডেমো কেন্দ্রীয় মসজিদ',
          address: 'Demo Address, Dhaka',
          city: 'Dhaka',
          isPublished: true,
        },
      });
      await tx.role.createMany({
        data: [
          { mosqueId: mosque.id, key: 'MOSQUE_ADMIN', name: 'মসজিদ প্রশাসক', permissions: ['*'], isSystem: true },
          { mosqueId: mosque.id, key: 'MEMBER', name: 'সদস্য', permissions: ['events:read', 'prayer-schedule:read'], isSystem: true },
        ],
      });
      await tx.donationFund.createMany({
        data: [
          { mosqueId: mosque.id, name: 'সাধারণ তহবিল' },
          { mosqueId: mosque.id, name: 'যাকাত' },
        ],
      });
    }

    const adminRole = await tx.role.findUniqueOrThrow({
      where: { mosqueId_key: { mosqueId: mosque.id, key: 'MOSQUE_ADMIN' } },
    });
    const passwordHash = await hash(password, 12);
    const user = await tx.user.upsert({
      where: { email },
      update: { name: 'ডেমো মসজিদ প্রশাসক', passwordHash, disabledAt: null, isPlatformAdmin: false },
      create: { email, name: 'ডেমো মসজিদ প্রশাসক', passwordHash },
    });
    await tx.membership.upsert({
      where: { userId_mosqueId: { userId: user.id, mosqueId: mosque.id } },
      update: { roleId: adminRole.id, status: 'ACTIVE' },
      create: { userId: user.id, mosqueId: mosque.id, roleId: adminRole.id, status: 'ACTIVE' },
    });
  });
  console.log(`Tenant admin: ${email}`);
  console.log(`Password: ${password}`);
  console.log(`Mosque slug: ${slug}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
