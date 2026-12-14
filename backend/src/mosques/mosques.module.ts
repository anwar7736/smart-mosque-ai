import { Module } from '@nestjs/common';
import { MosquesService } from './mosques.service';
import {
  PlatformMosquesController,
  PublicMosquesController,
  TenantMosquesController,
} from './mosques.controller';
import { AuthModule } from '../auth/auth.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';

@Module({
  imports: [AuthModule, PlatformSettingsModule],
  controllers: [
    PublicMosquesController,
    PlatformMosquesController,
    TenantMosquesController,
  ],
  providers: [MosquesService],
  exports: [MosquesService],
})
export class MosquesModule {}
