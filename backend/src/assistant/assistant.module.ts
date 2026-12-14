import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DonationsModule } from '../donations/donations.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { PublicAssistantController, TenantAssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [AuthModule, DonationsModule, PlatformSettingsModule],
  controllers: [PublicAssistantController, TenantAssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
