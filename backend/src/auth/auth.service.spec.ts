import { UnauthorizedException } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthEmailService } from './email.service';
import { AuthService } from './auth.service';

describe('AuthService workspace selection', () => {
  it('returns a user’s active mosque choices after checking credentials without requiring a slug', async () => {
    const user = {
      disabledAt: null,
      isPlatformAdmin: false,
      passwordHash: await hash('correct-password', 4),
      memberships: [
        { mosque: { name: 'North Mosque', slug: 'north-mosque' }, role: { key: 'MOSQUE_ADMIN' } },
        { mosque: { name: 'South Mosque', slug: 'south-mosque' }, role: { key: 'MEMBER' } },
      ],
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {} as JwtService,
      {} as AuthEmailService,
    );

    await expect(service.tenantOptions({
      email: '  USER@example.test ',
      password: 'correct-password',
    })).resolves.toEqual({
      mosques: [
        { name: 'North Mosque', slug: 'north-mosque', role: 'MOSQUE_ADMIN' },
        { name: 'South Mosque', slug: 'south-mosque', role: 'MEMBER' },
      ],
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: 'user@example.test' },
    }));
  });

  it('does not disclose workspace choices when the password is incorrect', async () => {
    const passwordHash = await hash('right-password', 4);
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          disabledAt: null,
          isPlatformAdmin: false,
          passwordHash,
          memberships: [],
        }),
      },
    } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {} as JwtService,
      {} as AuthEmailService,
    );

    await expect(service.tenantOptions({
      email: 'user@example.test',
      password: 'wrong-password',
    })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthService platform sign-in verification', () => {
  it('requires an authenticator code only for platform admins with two-factor enabled', async () => {
    const user = {
      disabledAt: null,
      isPlatformAdmin: true,
      passwordHash: await hash('correct-password', 4),
      twoFactorEnabledAt: new Date(),
      twoFactorSecretCipher: 'encrypted-secret',
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    } as unknown as PrismaService;
    const service = new AuthService(prisma, {} as JwtService, {} as AuthEmailService);

    await expect(service.platformLoginOptions({
      email: 'admin@example.test',
      password: 'correct-password',
    })).resolves.toEqual({ twoFactorRequired: true });
  });

  it('allows a verified platform admin to proceed when two-factor is not enabled', async () => {
    const user = {
      disabledAt: null,
      isPlatformAdmin: true,
      passwordHash: await hash('correct-password', 4),
      twoFactorEnabledAt: null,
      twoFactorSecretCipher: null,
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    } as unknown as PrismaService;
    const service = new AuthService(prisma, {} as JwtService, {} as AuthEmailService);

    await expect(service.platformLoginOptions({
      email: 'admin@example.test',
      password: 'correct-password',
    })).resolves.toEqual({ ready: true });
  });
});
