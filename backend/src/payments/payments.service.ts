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
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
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
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  async checkout(slug: string, input: CheckoutDonationDto) {
    const platformFeatures = await this.platformSettings.getFeatures();
    if (!platformFeatures.onlinePaymentsEnabled) {
      throw new ServiceUnavailableException('প্ল্যাটফর্মে আপাতত অনলাইন অনুদান বন্ধ রাখা হয়েছে।');
    }
    const mosque = await this.prisma.mosque.findFirst({
      where: {
        slug,
        isPublished: true,
        isSuspended: false,
        sslCommerzEnabled: true,
        onlinePaymentsEnabled: true,
      },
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
      throw new ServiceUnavailableException('এই মসজিদের জন্য অনলাইন অনুদান কনফিগার করা নেই।');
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
      throw new ServiceUnavailableException('পেমেন্ট কলব্যাকের জন্য API_PUBLIC_URL কনফিগার করতে হবে।');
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
        `SSLCommerz-এর সাথে সংযোগ করা যায়নি: ${error instanceof Error ? error.message : 'network error'}`,
      );
    }

    const gateway = await response.json().catch(() => null) as GatewayInitResponse | null;
    if (!response.ok || !gateway?.GatewayPageURL || gateway.status !== 'SUCCESS') {
      await this.donations.updateOnlineStatus(transactionId, DonationStatus.FAILED);
      throw new BadGatewayException(gateway?.failedreason || 'SSLCommerz কোনো পেমেন্ট সেশন ফেরত দেয়নি।');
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
    if (!donation) throw new NotFoundException('অনুদানের লেনদেনটি পাওয়া যায়নি।');

    if (status === 'success' || status === 'ipn') {
      if (!validationId) throw new BadRequestException('SSLCommerz validation ID প্রয়োজন।');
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
        throw new BadRequestException('SSLCommerz যাচাইকরণের তথ্য এই অনুদানের সাথে মিলছে না।');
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
      throw new BadRequestException('sandbox অবশ্যই boolean হতে হবে।');
    }
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.mosque.findUnique({
        where: { id: mosqueId },
        select: { sslCommerzPasswordCipher: true },
      });
      if (!existing) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
      const encryptedPassword = input.storePassword?.trim()
        ? encryptSecret(input.storePassword.trim())
        : existing.sslCommerzPasswordCipher;
      if (!encryptedPassword) {
        throw new BadRequestException('অনলাইন অনুদান চালু করার আগে merchant password প্রয়োজন।');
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
        transactionId: true,
        donatedAt: true,
        donorName: true,
        paymentMethod: true,
        type: true,
        fund: { select: { name: true } },
        mosque: { select: { name: true, slug: true, address: true, city: true, phone: true } },
      },
    });
    if (!donation) throw new NotFoundException('অনুদানের লেনদেনটি পাওয়া যায়নি।');
    return {
      status: donation.status,
      amount: Number(donation.amount),
      currency: donation.currency,
      transactionId: donation.transactionId,
      donatedAt: donation.donatedAt,
      donorName: donation.donorName,
      paymentMethod: donation.paymentMethod,
      type: donation.type,
      fundName: donation.fund?.name ?? null,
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
      throw new ServiceUnavailableException('মসজিদের merchant credentials উপলব্ধ নয়।');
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
        `SSLCommerz পেমেন্ট যাচাই করা যায়নি: ${error instanceof Error ? error.message : 'network error'}`,
      );
    }
    if (!response.ok) throw new BadGatewayException('SSLCommerz পেমেন্ট যাচাইকরণ ব্যর্থ হয়েছে।');
    const result = await response.json().catch(() => null) as GatewayValidationResponse | null;
    if (!result) throw new BadGatewayException('SSLCommerz সঠিক validation response ফেরত দেয়নি।');
    return result;
  }

  private gatewayBaseUrl(sandbox: boolean) {
    return sandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
  }

  private frontendResult(status: string, transactionId: string) {
    const frontend = this.config.get<string>('FRONTEND_URL')?.replace(/\/+$/, '');
    if (!frontend) throw new ServiceUnavailableException('FRONTEND_URL কনফিগার করতে হবে।');
    return {
      redirectUrl: `${frontend}/donation-result?status=${encodeURIComponent(status)}&tran_id=${encodeURIComponent(transactionId)}`,
    };
  }
}
