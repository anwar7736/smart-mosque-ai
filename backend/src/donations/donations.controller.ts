import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { DonationsService } from './donations.service';
import { CreateDonationDto } from './dto/create-donation.dto';
import { DonationQueryDto } from './dto/donation-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MosqueAccessGuard } from '../auth/mosque-access.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { CurrentMembership, CurrentUser } from '../auth/current-user.decorator';
import type { AccessTokenClaims, AuthenticatedMembership } from '../auth/auth.types';

@Controller('mosques/:slug/donations')
@UseGuards(JwtAuthGuard, MosqueAccessGuard, PermissionsGuard)
export class DonationsController {
  constructor(private readonly donations: DonationsService) {}

  @Get()
  @RequirePermissions('donations:read')
  list(
    @CurrentMembership() membership: AuthenticatedMembership,
    @Query() query: DonationQueryDto,
  ) {
    return this.donations.list(membership.mosqueId, query);
  }

  @Get('summary')
  @RequirePermissions('donations:reports')
  summary(
    @CurrentMembership() membership: AuthenticatedMembership,
    @Query() query: DonationQueryDto,
  ) {
    return this.donations.summary(membership.mosqueId, query);
  }

  @Post()
  @RequirePermissions('donations:create')
  create(
    @Body() input: CreateDonationDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.donations.createManual(
      membership.mosqueId,
      user.sub,
      membership.id,
      input,
    );
  }
}
