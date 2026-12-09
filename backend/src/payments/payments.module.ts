import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DonationsModule } from '../donations/donations.module';
import {
  PublicDonationController,
  PublicPaymentStatusController,
  SslCommerzCallbackController,
  SslCommerzSettingsController,
} from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [AuthModule, DonationsModule],
  controllers: [
    PublicDonationController,
    PublicPaymentStatusController,
    SslCommerzCallbackController,
    SslCommerzSettingsController,
  ],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
