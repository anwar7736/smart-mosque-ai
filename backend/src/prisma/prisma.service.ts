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
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
