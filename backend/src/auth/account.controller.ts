import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from './current-user.decorator';
import type { AccessTokenClaims } from './auth.types';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthService } from './auth.service';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';
import { TwoFactorCodeDto } from './dto/two-factor-code.dto';

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly auth: AuthService) {}

  @Get('profile')
  profile(@CurrentUser() user: AccessTokenClaims) {
    return this.auth.accountProfile(user.sub);
  }

  @Patch('profile')
  updateProfile(
    @CurrentUser() user: AccessTokenClaims,
    @Body() input: UpdateAccountProfileDto,
  ) {
    return this.auth.updateAccountProfile(user.sub, input);
  }

  @Get('security/two-factor')
  twoFactorStatus(@CurrentUser() user: AccessTokenClaims) {
    return this.auth.twoFactorStatus(user.sub);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('security/two-factor/setup')
  setupTwoFactor(@CurrentUser() user: AccessTokenClaims) {
    return this.auth.setupTwoFactor(user.sub);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('security/two-factor/confirm')
  confirmTwoFactor(
    @CurrentUser() user: AccessTokenClaims,
    @Body() input: TwoFactorCodeDto,
  ) {
    return this.auth.confirmTwoFactor(user.sub, input.code);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('security/two-factor/disable')
  disableTwoFactor(
    @CurrentUser() user: AccessTokenClaims,
    @Body() input: TwoFactorCodeDto,
  ) {
    return this.auth.disableTwoFactor(user.sub, input.code);
  }
}
