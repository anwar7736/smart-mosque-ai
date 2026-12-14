import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  PlatformMosqueFeaturesController,
  PlatformSettingsController,
  PublicSettingsController,
} from './platform-settings.controller';
import { PlatformSettingsService } from './platform-settings.service';

@Module({
  imports: [AuthModule],
  controllers: [
    PlatformSettingsController,
    PlatformMosqueFeaturesController,
    PublicSettingsController,
  ],
  providers: [PlatformSettingsService],
  exports: [PlatformSettingsService],
})
export class PlatformSettingsModule {}
