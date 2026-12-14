import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { UpdateMosqueFeaturesDto, UpdatePlatformFeaturesDto } from './platform-settings.dto';
import { PlatformSettingsService } from './platform-settings.service';

@Controller('platform/settings')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class PlatformSettingsController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @Get('features')
  getFeatures() {
    return this.settings.getFeatures();
  }

  @Patch('features')
  updateFeatures(@Body() input: UpdatePlatformFeaturesDto) {
    return this.settings.updateFeatures(input);
  }
}

@Controller('platform/mosques')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class PlatformMosqueFeaturesController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @Patch(':id/features')
  updateMosqueFeatures(@Param('id') id: string, @Body() input: UpdateMosqueFeaturesDto) {
    return this.settings.updateMosqueFeatures(id, input);
  }
}

@Controller('public/settings')
export class PublicSettingsController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @Get()
  getFeatures() {
    return this.settings.publicFeatures();
  }
}
