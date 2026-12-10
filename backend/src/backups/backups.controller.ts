import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createReadStream } from 'node:fs';
import { basename } from 'node:path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { BackupsService } from './backups.service';

@Controller('platform/backups')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  @Get()
  list() {
    return this.backups.list();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  create() {
    return this.backups.create();
  }

  @Get(':id/download')
  async download(@Param('id') id: string) {
    const path = await this.backups.getPath(id);
    return new StreamableFile(createReadStream(path), {
      type: 'application/zip',
      disposition: `attachment; filename="${basename(path)}"`,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string): Promise<void> {
    await this.backups.delete(id);
  }
}
