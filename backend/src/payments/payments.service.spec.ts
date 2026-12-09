import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { DonationsService } from '../donations/donations.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService public status', () => {
  function makeService(donation: unknown) {
    const prisma = {
      donation: { findUnique: jest.fn().mockResolvedValue(donation) },
    } as unknown as PrismaService;
    return new PaymentsService(
      prisma,
      {} as DonationsService,
      {} as ConfigService,
    );
  }

  it('returns only public payment confirmation details', async () => {
    const service = makeService({
      status: 'PAID',
      amount: new Prisma.Decimal('25.50'),
      currency: 'BDT',
      mosque: { name: 'Central Mosque', slug: 'central-mosque' },
      donorEmail: 'private@example.test',
    });

    await expect(service.getPublicPaymentStatus('transaction-id')).resolves.toEqual({
      status: 'PAID',
      amount: 25.5,
      currency: 'BDT',
      mosque: { name: 'Central Mosque', slug: 'central-mosque' },
    });
  });

  it('returns not found for an unknown transaction', async () => {
    const service = makeService(null);

    await expect(service.getPublicPaymentStatus('unknown')).rejects.toBeInstanceOf(NotFoundException);
  });
});
