import { ConflictException } from '@nestjs/common';
import { compare } from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuthEmailService } from '../auth/email.service';
import type { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { MosquesService } from './mosques.service';

describe('MosquesService public registration', () => {
  it('verifies email and atomically creates a private mosque with its first active admin', async () => {
    let verification: Record<string, any> | null = null;
    let mosqueSlug = '';
    const updateVerification = jest.fn(async ({ data }: { data: Record<string, any> }) => {
      if (!verification || verification.consumedAt) return { count: 0 };
      if (data.attempts) verification.attempts += 1;
      if (data.verifiedAt) {
        verification.verifiedAt = data.verifiedAt;
        verification.tokenHash = data.tokenHash;
      }
      if (data.consumedAt) verification.consumedAt = data.consumedAt;
      return { count: 1 };
    });
    const tx = {
      authVerification: {
        updateMany: updateVerification,
      },
      user: {
        create: jest.fn(async ({ data }: { data: Record<string, any> }) => ({
          id: 'user-1',
          name: data.name,
          email: data.email,
        })),
      },
      mosque: {
        findUnique: jest.fn(async () => null),
        create: jest.fn(async ({ data }: { data: Record<string, any> }) => {
          mosqueSlug = data.slug;
          return { id: 'mosque-1', slug: data.slug, name: data.name };
        }),
      },
      role: {
        createMany: jest.fn(),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'admin-role' }),
      },
      membership: {
        create: jest.fn().mockResolvedValue({ id: 'membership-1' }),
      },
      donationFund: { createMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      authVerification: {
        findFirst: jest.fn(async ({ where }: { where: Record<string, any> }) => {
          if (where.createdAt) return null;
          if (!verification || verification.consumedAt) return null;
          if (where.tokenHash && where.tokenHash !== verification.tokenHash) return null;
          return verification;
        }),
        create: jest.fn(async ({ data }: { data: Record<string, any> }) => {
          verification = {
            id: 'verification-1',
            attempts: 0,
            verifiedAt: null,
            tokenHash: null,
            consumedAt: null,
            ...data,
          };
          return verification;
        }),
        updateMany: updateVerification,
      },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    let sentCode = '';
    const email = {
      sendVerificationCode: jest.fn(async (_email: string, _name: string, code: string) => {
        sentCode = code;
      }),
    };
    const service = new MosquesService(
      prisma as unknown as PrismaService,
      email as unknown as AuthEmailService,
      {} as PlatformSettingsService,
    );

    await service.sendRegistrationCode({ email: ' ADMIN@EXAMPLE.COM ', name: 'Admin Name' });
    expect(email.sendVerificationCode).toHaveBeenCalledWith('admin@example.com', 'Admin Name', expect.any(String));
    expect(await compare(sentCode, verification!.codeHash)).toBe(true);

    const { registration_token: registrationToken } = await service.verifyRegistrationCode({
      email: 'admin@example.com',
      otp: sentCode,
    });
    const result = await service.registerMosque({
      mosqueName: 'Central Mosque',
      name: 'Admin Name',
      email: 'admin@example.com',
      address: '12 Main Street',
      city: 'Dhaka',
      phone: '',
      password: 'a-secure-password',
      registration_token: registrationToken,
    });

    expect(result.mosque).toEqual({ id: 'mosque-1', slug: 'central-mosque', name: 'Central Mosque' });
    expect(mosqueSlug).toBe('central-mosque');
    expect(tx.mosque.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ isPublished: false }),
    }));
    expect(tx.membership.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'ACTIVE', roleId: 'admin-role' }),
    }));
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'admin@example.com', phone: null }),
    }));
    expect(await compare('a-secure-password', tx.user.create.mock.calls[0][0].data.passwordHash)).toBe(true);
    await expect(service.registerMosque({
      mosqueName: 'Central Mosque',
      name: 'Admin Name',
      email: 'admin@example.com',
      address: '12 Main Street',
      city: 'Dhaka',
      password: 'a-secure-password',
      registration_token: registrationToken,
    })).rejects.toBeInstanceOf(ConflictException);
  });
});
