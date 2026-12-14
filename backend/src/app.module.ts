import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health.controller';
import { AuthModule } from './auth/auth.module';
import { MosquesModule } from './mosques/mosques.module';
import { DonationsModule } from './donations/donations.module';
import { OperationsModule } from './operations/operations.module';
import { AssistantModule } from './assistant/assistant.module';
import { PaymentsModule } from './payments/payments.module';
import { BackupsModule } from './backups/backups.module';
import { PlatformSettingsModule } from './platform-settings/platform-settings.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    MosquesModule,
    DonationsModule,
    OperationsModule,
    AssistantModule,
    PaymentsModule,
    BackupsModule,
    PlatformSettingsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
