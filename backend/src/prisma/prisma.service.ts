import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
    await this.ensureAccountSettingsColumns();
  }

  private async ensureAccountSettingsColumns() {
    await this.$executeRawUnsafe(`
      ALTER TABLE "User"
        ADD COLUMN IF NOT EXISTS "address" TEXT,
        ADD COLUMN IF NOT EXISTS "photoUrl" TEXT,
        ADD COLUMN IF NOT EXISTS "twoFactorSecretCipher" TEXT,
        ADD COLUMN IF NOT EXISTS "twoFactorEnabledAt" TIMESTAMP(3)
    `);
    await this.$executeRawUnsafe(`
      ALTER TABLE "Mosque"
        ADD COLUMN IF NOT EXISTS "onlinePaymentsEnabled" BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS "aiAssistantEnabled" BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS "supportImageUrl" TEXT
    `);
    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PlatformSetting" (
        "key" TEXT NOT NULL PRIMARY KEY,
        "value" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL
      )
    `);
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
