import {
  Body,
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MosquesService } from './mosques.service';
import { CreateMosqueDto } from './dto/create-mosque.dto';
import {
  MosqueRegistrationCodeDto,
  MosqueRegistrationDto,
  MosqueRegistrationVerificationDto,
} from './dto/mosque-registration.dto';
import { UpdateMosqueProfileDto } from './dto/update-mosque-profile.dto';
import { AddMemberDto } from './dto/add-member.dto';
import { ChangeMemberRoleDto, CreateRoleDto } from './dto/role.dto';
import { UpdateMosqueStatusDto } from './dto/update-mosque-status.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { MosqueAccessGuard } from '../auth/mosque-access.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { CurrentMembership, CurrentUser } from '../auth/current-user.decorator';
import type { AccessTokenClaims, AuthenticatedMembership } from '../auth/auth.types';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthService } from '../auth/auth.service';

@Controller('public/mosques')
export class PublicMosquesController {
  constructor(private readonly mosques: MosquesService) {}

  @Post('registration/send-code')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  sendRegistrationCode(@Body() input: MosqueRegistrationCodeDto) {
    return this.mosques.sendRegistrationCode(input);
  }

  @Post('registration/verify-code')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  verifyRegistrationCode(@Body() input: MosqueRegistrationVerificationDto) {
    return this.mosques.verifyRegistrationCode(input);
  }

  @Post('registration/complete')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  registerMosque(@Body() input: MosqueRegistrationDto) {
    return this.mosques.registerMosque(input);
  }

  @Get()
  list(
    @Query('q') query?: string,
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    const latitude = parseCoordinate(lat, -90, 90);
    const longitude = parseCoordinate(lng, -180, 180);
    if ((latitude === undefined) !== (longitude === undefined)) {
      throw new BadRequestException('কাছের মসজিদ খোঁজার জন্য lat ও lng উভয়ই প্রয়োজন।');
    }
    return this.mosques.listPublic(query, city, latitude, longitude);
  }

  @Get(':slug')
  profile(@Param('slug') slug: string) {
    return this.mosques.getPublicProfile(slug);
  }
}

@Controller('platform/mosques')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class PlatformMosquesController {
  constructor(
    private readonly mosques: MosquesService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  list() {
    return this.mosques.listPlatformMosques();
  }

  @Post()
  create(@Body() input: CreateMosqueDto, @CurrentUser() user: AccessTokenClaims) {
    return this.mosques.createMosque(input, user.sub);
  }

  @Post(':id/admin-invite')
  issueInitialAdminInvite(@Param('id') id: string) {
    return this.auth.issueInitialAdminInvite(id);
  }

  @Patch(':id')
  updateStatus(
    @Param('id') id: string,
    @Body() input: UpdateMosqueStatusDto,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.mosques.updatePlatformStatus(id, user.sub, input);
  }
}

@Controller('mosques/:slug')
@UseGuards(JwtAuthGuard, MosqueAccessGuard)
export class TenantMosquesController {
  constructor(private readonly mosques: MosquesService) {}

  @Get('members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:read')
  listMembers(@CurrentMembership() membership: AuthenticatedMembership) {
    return this.mosques.listMembers(membership.mosqueId);
  }

  @Get('roles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:read')
  listRoles(@CurrentMembership() membership: AuthenticatedMembership) {
    return this.mosques.listRoles(membership.mosqueId);
  }

  @Patch('profile')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('mosque:profile:update')
  updateProfile(
    @Body() input: UpdateMosqueProfileDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.mosques.updateProfile(membership.mosqueId, user.sub, membership.id, input);
  }

  @Get('features')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('mosque:profile:update')
  getFeatures(@CurrentMembership() membership: AuthenticatedMembership) {
    return this.mosques.getTenantFeatures(membership.mosqueId);
  }

  @Post('members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:create')
  addMember(
    @Body() input: AddMemberDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.mosques.addMember(membership.mosqueId, user.sub, membership.id, input);
  }

  @Post('roles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('roles:manage')
  createRole(
    @Body() input: CreateRoleDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.mosques.createRole(membership.mosqueId, user.sub, membership.id, input);
  }

  @Patch('members/:membershipId/role')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('roles:manage')
  updateMemberRole(
    @Param('membershipId') targetMembershipId: string,
    @Body() input: ChangeMemberRoleDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.mosques.updateMemberRole(
      membership.mosqueId,
      user.sub,
      membership.id,
      targetMembershipId,
      input,
    );
  }
}

function parseCoordinate(value: string | undefined, min: number, max: number): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new BadRequestException('মানচিত্রের অবস্থানভিত্তিক অক্ষাংশ বা দ্রাঘিমাংশ সঠিক নয়।');
  }
  return parsed;
}
