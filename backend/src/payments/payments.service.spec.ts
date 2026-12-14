import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { DonationsService } from '../donations/donations.service';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService public status', () => {
  function makeService(donation: unknown, onlinePaymentsEnabled = true) {
    const prisma = {
      donation: { findUnique: jest.fn().mockResolvedValue(donation) },
    } as unknown as PrismaService;
    return new PaymentsService(
      prisma,
      {} as DonationsService,
      {} as ConfigService,
      { getFeatures: jest.fn().mockResolvedValue({ onlinePaymentsEnabled }) } as unknown as PlatformSettingsService,
    );
  }

  it('returns only public payment confirmation details', async () => {
    const service = makeService({
      status: 'PAID',
      amount: new Prisma.Decimal('25.50'),
      currency: 'BDT',
      transactionId: 'transaction-id',
      donatedAt: new Date('2025-01-02T03:04:05.000Z'),
      donorName: 'Donor Name',
      paymentMethod: 'ONLINE',
      type: 'INDIVIDUAL',
      fund: { name: 'General Fund' },
      mosque: { name: 'Central Mosque', slug: 'central-mosque' },
      donorEmail: 'private@example.test',
    });

    await expect(service.getPublicPaymentStatus('transaction-id')).resolves.toEqual({
      status: 'PAID',
      amount: 25.5,
      currency: 'BDT',
      transactionId: 'transaction-id',
      donatedAt: new Date('2025-01-02T03:04:05.000Z'),
      donorName: 'Donor Name',
      paymentMethod: 'ONLINE',
      type: 'INDIVIDUAL',
      fundName: 'General Fund',
      mosque: { name: 'Central Mosque', slug: 'central-mosque' },
    });
  });

  it('returns not found for an unknown transaction', async () => {
    const service = makeService(null);

    await expect(service.getPublicPaymentStatus('unknown')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects checkout when online payments are globally disabled', async () => {
    const service = makeService(null, false);

    await expect(service.checkout('central-mosque', {} as Parameters<PaymentsService['checkout']>[1]))
      .rejects.toThrow('প্ল্যাটফর্মে আপাতত অনলাইন অনুদান বন্ধ রাখা হয়েছে।');
  });
});
