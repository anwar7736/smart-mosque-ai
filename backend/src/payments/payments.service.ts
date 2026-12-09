import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DonationStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { decryptSecret, encryptSecret } from '../common/secret-cipher';
import { writeAudit } from '../common/audit';
import { DonationsService } from '../donations/donations.service';
import { CheckoutDonationDto, SslCommerzSettingsDto } from './dto/checkout-donation.dto';

type GatewayInitResponse = {
  status?: string;
  failedreason?: string;
  GatewayPageURL?: string;
  sessionkey?: string;
  tran_id?: string;
};

type GatewayValidationResponse = {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly donations: DonationsService,
    private readonly config: ConfigService,
  ) {}

  async checkout(slug: string, input: CheckoutDonationDto) {
    const mosque = await this.prisma.mosque.findFirst({
      where: { slug, isPublished: true, isSuspended: false, sslCommerzEnabled: true },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        sslCommerzStoreId: true,
        sslCommerzPasswordCipher: true,
        sslCommerzSandbox: true,
      },
    });
    if (!mosque?.sslCommerzStoreId || !mosque.sslCommerzPasswordCipher) {
      throw new ServiceUnavailableException('Online donations are not configured for this mosque.');
    }

    const transactionId = randomUUID();
    const donation = await this.donations.createPendingOnline(mosque.id, {
      ...input,
      donorEmail: input.donorEmail,
    }, transactionId);
    const password = decryptSecret(mosque.sslCommerzPasswordCipher);
    const baseUrl = this.gatewayBaseUrl(mosque.sslCommerzSandbox);
    const apiUrl = `${baseUrl}/gwprocess/v4/api.php`;
    const apiUrlBase = this.config.get<string>('API_PUBLIC_URL')?.replace(/\/+$/, '');
    if (!apiUrlBase) {
      await this.donations.updateOnlineStatus(transactionId, DonationStatus.FAILED);
      throw new ServiceUnavailableException('API_PUBLIC_URL must be configured for payment callbacks.');
    }

    const form = new URLSearchParams({
      store_id: mosque.sslCommerzStoreId,
      store_passwd: password,
      total_amount: Number(donation.amount).toFixed(2),
      currency: 'BDT',
      tran_id: transactionId,
      success_url: `${apiUrlBase}/api/public/payments/sslcommerz/success`,
      fail_url: `${apiUrlBase}/api/public/payments/sslcommerz/fail`,
      cancel_url: `${apiUrlBase}/api/public/payments/sslcommerz/cancel`,
      ipn_url: `${apiUrlBase}/api/public/payments/sslcommerz/ipn`,
      cus_name: input.donorName,
      cus_email: input.donorEmail,
      cus_add1: mosque.address,
      cus_city: mosque.city,
      cus_country: 'Bangladesh',
      cus_phone: input.donorPhone || '01700000000',
      shipping_method: 'NO',
      product_name: `Donation for ${mosque.name}`,
      product_category: 'Donation',
      product_profile: 'non-physical-goods',
      num_of_item: '1',
    });

    let response: Response;
    try {
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
        signal: AbortSignal.timeout(12_000),
      });
    } catch (error) {
      await this.donations.updateOnlineStatus(transactionId, DonationStatus.FAILED);
      throw new ServiceUnavailableException(
        `Could not connect to SSLCommerz: ${error instanceof Error ? error.message : 'network error'}`,
      );
    }

    const gateway = await response.json().catch(() => null) as GatewayInitResponse | null;
    if (!response.ok || !gateway?.GatewayPageURL || gateway.status !== 'SUCCESS') {
      await this.donations.updateOnlineStatus(transactionId, DonationStatus.FAILED);
      throw new BadGatewayException(gateway?.failedreason || 'SSLCommerz did not return a payment session.');
    }

    return {
      donationId: donation.id,
      transactionId,
      checkoutUrl: gateway.GatewayPageURL,
    };
  }

  async handleCallback(
    status: 'success' | 'fail' | 'cancel' | 'ipn',
    transactionId: string,
    validationId?: string,
  ) {
    const donation = await this.prisma.donation.findUnique({
      where: { transactionId },
      include: {
        mosque: {
          select: {
            sslCommerzStoreId: true,
            sslCommerzPasswordCipher: true,
            sslCommerzSandbox: true,
          },
        },
      },
    });
    if (!donation) throw new NotFoundException('Donation transaction not found.');

    if (status === 'success' || status === 'ipn') {
      if (!validationId) throw new BadRequestException('SSLCommerz validation ID is required.');
      const verified = await this.validatePayment(
        donation.mosque.sslCommerzStoreId,
        donation.mosque.sslCommerzPasswordCipher,
        donation.mosque.sslCommerzSandbox,
        validationId,
      );
      if (
        verified.status !== 'VALID' && verified.status !== 'VALIDATED'
        || verified.tran_id !== transactionId
        || verified.currency !== donation.currency
        || new Prisma.Decimal(verified.amount ?? '0').comparedTo(donation.amount) !== 0
      ) {
        throw new BadRequestException('SSLCommerz validation details do not match this donation.');
      }
      await this.donations.updateOnlineStatus(
        transactionId,
        DonationStatus.PAID,
        verified.val_id ?? validationId,
      );
      return this.frontendResult('success', transactionId);
    }

    await this.donations.updateOnlineStatus(transactionId, DonationStatus.FAILED);
    return this.frontendResult(status, transactionId);
  }

  async updateMerchantSettings(
    mosqueId: string,
    userId: string,
    membershipId: string,
    input: SslCommerzSettingsDto,
  ) {
    if (typeof input.sandbox !== 'boolean') {
      throw new BadRequestException('sandbox must be a boolean.');
    }
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.mosque.findUnique({
        where: { id: mosqueId },
        select: { sslCommerzPasswordCipher: true },
      });
      if (!existing) throw new NotFoundException('Mosque not found.');
      const encryptedPassword = input.storePassword?.trim()
        ? encryptSecret(input.storePassword.trim())
        : existing.sslCommerzPasswordCipher;
      if (!encryptedPassword) {
        throw new BadRequestException('A merchant password is required before enabling online donations.');
      }
      const updated = await tx.mosque.update({
        where: { id: mosqueId },
        data: {
          sslCommerzStoreId: input.storeId.trim(),
          sslCommerzPasswordCipher: encryptedPassword,
          sslCommerzSandbox: input.sandbox,
          sslCommerzEnabled: true,
        },
        select: { id: true, sslCommerzEnabled: true, sslCommerzSandbox: true, sslCommerzStoreId: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'payment.merchant.configured',
        entity: 'Mosque', entityId: mosqueId,
        details: { sandbox: input.sandbox },
      });
      return updated;
    });
  }

  async getPublicPaymentStatus(transactionId: string) {
    const donation = await this.prisma.donation.findUnique({
      where: { transactionId },
      select: {
        status: true,
        amount: true,
        currency: true,
        mosque: { select: { name: true, slug: true } },
      },
    });
    if (!donation) throw new NotFoundException('Donation transaction not found.');
    return {
      status: donation.status,
      amount: Number(donation.amount),
      currency: donation.currency,
      mosque: donation.mosque,
    };
  }

  private async validatePayment(
    storeId: string | null,
    encryptedPassword: string | null,
    sandbox: boolean,
    validationId: string,
  ): Promise<GatewayValidationResponse> {
    if (!storeId || !encryptedPassword) {
      throw new ServiceUnavailableException('Mosque merchant credentials are unavailable.');
    }
    const params = new URLSearchParams({
      val_id: validationId,
      store_id: storeId,
      store_passwd: decryptSecret(encryptedPassword),
      format: 'json',
    });
    let response: Response;
    try {
      response = await fetch(
        `${this.gatewayBaseUrl(sandbox)}/validator/api/validationserverAPI.php?${params}`,
        { signal: AbortSignal.timeout(12_000), cache: 'no-store' },
      );
    } catch (error) {
      throw new ServiceUnavailableException(
        `Could not verify the SSLCommerz payment: ${error instanceof Error ? error.message : 'network error'}`,
      );
    }
    if (!response.ok) throw new BadGatewayException('SSLCommerz payment verification failed.');
    const result = await response.json().catch(() => null) as GatewayValidationResponse | null;
    if (!result) throw new BadGatewayException('SSLCommerz returned an invalid validation response.');
    return result;
  }

  private gatewayBaseUrl(sandbox: boolean) {
    return sandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
  }

  private frontendResult(status: string, transactionId: string) {
    const frontend = this.config.get<string>('FRONTEND_URL')?.replace(/\/+$/, '');
    if (!frontend) throw new ServiceUnavailableException('FRONTEND_URL must be configured.');
    return {
      redirectUrl: `${frontend}/donation-result?status=${encodeURIComponent(status)}&tran_id=${encodeURIComponent(transactionId)}`,
    };
  }
}
