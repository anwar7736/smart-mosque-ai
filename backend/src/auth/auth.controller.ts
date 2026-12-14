import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { TenantOptionsDto } from './dto/tenant-options.dto';
import { EmailOnlyDto, EmailVerificationDto, PasswordResetDto } from './dto/email-verification.dto';
import { AdminInviteDto, AdminInviteAcceptDto } from './dto/admin-invite.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() input: LoginDto) {
    return this.auth.login(input);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('tenant-options')
  tenantOptions(@Body() input: TenantOptionsDto) {
    return this.auth.tenantOptions(input);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('platform-login-options')
  platformLoginOptions(@Body() input: TenantOptionsDto) {
    return this.auth.platformLoginOptions(input);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password-reset/send-otp')
  sendMemberPasswordResetCode(@Body() input: EmailOnlyDto) {
    return this.auth.sendPasswordResetCode(input, false);
  }

  @Post('password-reset/otp-expiration')
  memberPasswordResetExpiration(@Body() input: EmailOnlyDto) {
    return this.auth.passwordResetExpiration(input, false);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password-reset/verify-otp')
  verifyMemberPasswordResetCode(@Body() input: EmailVerificationDto) {
    return this.auth.verifyPasswordResetCode(input, false);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password-reset/reset')
  resetMemberPassword(@Body() input: PasswordResetDto) {
    return this.auth.resetPassword(input, false);
  }

  @Post('initial-admin-invite/verify')
  verifyInitialAdminInvite(@Body() input: AdminInviteDto) {
    return this.auth.verifyInitialAdminInvite(input);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('initial-admin-invite/accept')
  acceptInitialAdminInvite(@Body() input: AdminInviteAcceptDto) {
    return this.auth.acceptInitialAdminInvite(input);
  }
}

@Controller('platform/password-reset')
export class PlatformPasswordResetController {
  constructor(private readonly auth: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('send-otp')
  sendCode(@Body() input: EmailOnlyDto) {
    return this.auth.sendPasswordResetCode(input, true);
  }

  @Post('otp-expiration')
  expiration(@Body() input: EmailOnlyDto) {
    return this.auth.passwordResetExpiration(input, true);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify-otp')
  verifyCode(@Body() input: EmailVerificationDto) {
    return this.auth.verifyPasswordResetCode(input, true);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset')
  reset(@Body() input: PasswordResetDto) {
    return this.auth.resetPassword(input, true);
  }
}
