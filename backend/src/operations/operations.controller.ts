import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AccessTokenClaims, AuthenticatedMembership } from '../auth/auth.types';
import { CurrentMembership, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MosqueAccessGuard } from '../auth/mosque-access.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import {
  AssignmentStatusDto,
  CreateAssetDto,
  CreateEventDto,
  CreateExpenseDto,
  CreateVolunteerAssignmentDto,
  CreateVolunteerDto,
  UpdateAssetDto,
  UpdateEventDto,
  UpdateExpenseDto,
  UpsertPrayerScheduleDto,
} from './dto/operations.dto';
import { OperationsService } from './operations.service';

@Controller('mosques/:slug')
@UseGuards(JwtAuthGuard, MosqueAccessGuard, PermissionsGuard)
export class OperationsController {
  constructor(private readonly operations: OperationsService) {}

  @Get('expenses')
  @RequirePermissions('expenses:read')
  listExpenses(@CurrentMembership() member: AuthenticatedMembership) {
    return this.operations.listExpenses(member.mosqueId);
  }

  @Post('expenses')
  @RequirePermissions('expenses:create')
  createExpense(
    @Body() input: CreateExpenseDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.createExpense(member.mosqueId, user.sub, member.id, input);
  }

  @Patch('expenses/:id')
  @RequirePermissions('expenses:update')
  updateExpense(
    @Param('id') id: string,
    @Body() input: UpdateExpenseDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.updateExpense(member.mosqueId, user.sub, member.id, id, input);
  }

  @Delete('expenses/:id')
  @RequirePermissions('expenses:delete')
  deleteExpense(
    @Param('id') id: string,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.deleteExpense(member.mosqueId, user.sub, member.id, id);
  }

  @Get('assets')
  @RequirePermissions('assets:read')
  listAssets(@CurrentMembership() member: AuthenticatedMembership) {
    return this.operations.listAssets(member.mosqueId);
  }

  @Post('assets')
  @RequirePermissions('assets:create')
  createAsset(
    @Body() input: CreateAssetDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.createAsset(member.mosqueId, user.sub, member.id, input);
  }

  @Patch('assets/:id')
  @RequirePermissions('assets:update')
  updateAsset(
    @Param('id') id: string,
    @Body() input: UpdateAssetDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.updateAsset(member.mosqueId, user.sub, member.id, id, input);
  }

  @Get('events')
  @RequirePermissions('events:read')
  listEvents(@CurrentMembership() member: AuthenticatedMembership) {
    return this.operations.listEvents(member.mosqueId);
  }

  @Post('events')
  @RequirePermissions('events:create')
  createEvent(
    @Body() input: CreateEventDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.createEvent(member.mosqueId, user.sub, member.id, input);
  }

  @Patch('events/:id')
  @RequirePermissions('events:update')
  updateEvent(
    @Param('id') id: string,
    @Body() input: UpdateEventDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.updateEvent(member.mosqueId, user.sub, member.id, id, input);
  }

  @Get('volunteers')
  @RequirePermissions('volunteers:read')
  listVolunteers(@CurrentMembership() member: AuthenticatedMembership) {
    return this.operations.listVolunteers(member.mosqueId);
  }

  @Post('volunteers')
  @RequirePermissions('volunteers:create')
  createVolunteer(
    @Body() input: CreateVolunteerDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.createVolunteer(member.mosqueId, user.sub, member.id, input);
  }

  @Post('volunteers/assignments')
  @RequirePermissions('volunteers:update')
  assignVolunteer(
    @Body() input: CreateVolunteerAssignmentDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.assignVolunteer(member.mosqueId, user.sub, member.id, input);
  }

  @Patch('volunteers/assignments/:id')
  @RequirePermissions('volunteers:update')
  updateAssignment(
    @Param('id') id: string,
    @Body() input: AssignmentStatusDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.updateAssignment(member.mosqueId, user.sub, member.id, id, input);
  }

  @Get('prayer-schedule')
  @RequirePermissions('prayer-schedule:read')
  listPrayerSchedules(
    @CurrentMembership() member: AuthenticatedMembership,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.operations.listPrayerSchedules(member.mosqueId, from, to);
  }

  @Put('prayer-schedule')
  @RequirePermissions('prayer-schedule:update')
  savePrayerSchedule(
    @Body() input: UpsertPrayerScheduleDto,
    @CurrentMembership() member: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.operations.savePrayerSchedule(member.mosqueId, user.sub, member.id, input);
  }
}
