import { Body, Controller, Get, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AccessTokenClaims, AuthenticatedMembership } from '../auth/auth.types';
import { CurrentMembership, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MosqueAccessGuard } from '../auth/mosque-access.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { CheckoutDonationDto, SslCommerzCallbackDto, SslCommerzSettingsDto } from './dto/checkout-donation.dto';
import { PaymentsService } from './payments.service';

@Controller('public/mosques/:slug/donations')
export class PublicDonationController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('checkout')
  checkout(@Param('slug') slug: string, @Body() input: CheckoutDonationDto) {
    return this.payments.checkout(slug, input);
  }
}

@Controller('public/payments')
export class PublicPaymentStatusController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':transactionId')
  status(@Param('transactionId') transactionId: string) {
    return this.payments.getPublicPaymentStatus(transactionId);
  }
}

@Controller('public/payments/sslcommerz')
export class SslCommerzCallbackController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('success')
  async success(@Body() input: SslCommerzCallbackDto, @Res() response: Response) {
    const result = await this.payments.handleCallback('success', input.tran_id, input.val_id);
    return response.redirect(303, result.redirectUrl);
  }

  @Post('ipn')
  async ipn(@Body() input: SslCommerzCallbackDto, @Res() response: Response) {
    const result = await this.payments.handleCallback('ipn', input.tran_id, input.val_id);
    return response.redirect(303, result.redirectUrl);
  }

  @Post('fail')
  async fail(@Body() input: SslCommerzCallbackDto, @Res() response: Response) {
    const result = await this.payments.handleCallback('fail', input.tran_id);
    return response.redirect(303, result.redirectUrl);
  }

  @Post('cancel')
  async cancel(@Body() input: SslCommerzCallbackDto, @Res() response: Response) {
    const result = await this.payments.handleCallback('cancel', input.tran_id);
    return response.redirect(303, result.redirectUrl);
  }
}

@Controller('mosques/:slug/settings/sslcommerz')
@UseGuards(JwtAuthGuard, MosqueAccessGuard, PermissionsGuard)
export class SslCommerzSettingsController {
  constructor(private readonly payments: PaymentsService) {}

  @Patch()
  @RequirePermissions('payments:configure')
  update(
    @Body() input: SslCommerzSettingsDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.payments.updateMerchantSettings(membership.mosqueId, user.sub, membership.id, input);
  }
}
