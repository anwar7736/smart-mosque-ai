import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { decryptSecret, encryptSecret } from '../common/secret-cipher';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenClaims } from './auth.types';
import { AuthEmailService } from './email.service';
import { AdminInviteAcceptDto, AdminInviteDto } from './dto/admin-invite.dto';
import { EmailOnlyDto, EmailVerificationDto, PasswordResetDto } from './dto/email-verification.dto';
import { LoginDto } from './dto/login.dto';
import { TenantOptionsDto } from './dto/tenant-options.dto';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';
import { generateTotpSecret, verifyTotp } from './totp';

type VerificationPurpose = 'MEMBER_PASSWORD_RESET' | 'PLATFORM_PASSWORD_RESET';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: AuthEmailService,
  ) {}

  async tenantOptions(input: TenantOptionsDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(input.email) },
      include: {
        memberships: {
          where: { status: 'ACTIVE', mosque: { isSuspended: false } },
          include: {
            mosque: { select: { name: true, slug: true } },
            role: { select: { key: true } },
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });
    if (!user || user.disabledAt || user.isPlatformAdmin || !(await compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।');
    }
    if (user.twoFactorEnabledAt && !verifyStoredTotp(user.twoFactorSecretCipher, input.otp)) {
      if (!input.otp) return { twoFactorRequired: true, mosques: [] };
      throw new UnauthorizedException('অথেনটিকেটর কোড সঠিক নয় অথবা এর মেয়াদ শেষ হয়েছে।');
    }

    return {
      mosques: user.memberships.map(({ mosque, role }) => ({
        name: mosque.name,
        slug: mosque.slug,
        role: role.key,
      })),
    };
  }

  async platformLoginOptions(input: TenantOptionsDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(input.email) },
      select: {
        disabledAt: true,
        isPlatformAdmin: true,
        passwordHash: true,
        twoFactorEnabledAt: true,
        twoFactorSecretCipher: true,
      },
    });
    if (
      !user ||
      user.disabledAt ||
      !user.isPlatformAdmin ||
      !(await compare(input.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।');
    }
    if (user.twoFactorEnabledAt && !verifyStoredTotp(user.twoFactorSecretCipher, input.otp)) {
      if (!input.otp) return { twoFactorRequired: true };
      throw new UnauthorizedException('অথেনটিকেটর কোড সঠিক নয় অথবা এর মেয়াদ শেষ হয়েছে।');
    }
    return { ready: true };
  }

  async sendPasswordResetCode(input: EmailOnlyDto, platformOnly: boolean) {
    const email = normalizeEmail(input.email);
    const user = await this.prisma.user.findFirst({
      where: {
        email,
        disabledAt: null,
        ...(platformOnly
          ? { isPlatformAdmin: true }
          : {
              isPlatformAdmin: false,
              memberships: { some: { status: 'ACTIVE', mosque: { isSuspended: false } } },
            }),
      },
      select: { name: true },
    });
    if (user) {
      await this.createVerification(this.passwordResetPurpose(platformOnly), email, user.name);
    }
    return { message: 'অ্যাকাউন্টটি যোগ্য হলে একটি যাচাইকরণ কোড পাঠানো হয়েছে।' };
  }

  async passwordResetExpiration(input: EmailOnlyDto, platformOnly: boolean) {
    const verification = await this.latestVerification(
      this.passwordResetPurpose(platformOnly),
      normalizeEmail(input.email),
    );
    if (!verification || verification.verifiedAt || verification.codeExpiresAt <= new Date()) return -1;
    return Math.max(0, Math.floor((verification.codeExpiresAt.getTime() - Date.now()) / 1000));
  }

  async verifyPasswordResetCode(input: EmailVerificationDto, platformOnly: boolean) {
    return this.verifyCode(
      this.passwordResetPurpose(platformOnly),
      normalizeEmail(input.email),
      input.otp,
    );
  }

  async resetPassword(input: PasswordResetDto, platformOnly: boolean) {
    const email = normalizeEmail(input.email);
    const verification = await this.latestVerification(this.passwordResetPurpose(platformOnly), email);
    if (!isValidToken(verification, input.reset_token)) {
      throw new ConflictException('পাসওয়ার্ড পুনঃনির্ধারণের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }
    if (!verification) throw new ConflictException('পাসওয়ার্ড পুনঃনির্ধারণের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');

    const user = await this.prisma.user.findFirst({
      where: {
        email,
        disabledAt: null,
        ...(platformOnly
          ? { isPlatformAdmin: true }
          : {
              isPlatformAdmin: false,
              memberships: { some: { status: 'ACTIVE', mosque: { isSuspended: false } } },
            }),
      },
      select: { id: true },
    });
    if (!user) throw new ConflictException('পাসওয়ার্ড পুনঃনির্ধারণের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.authVerification.updateMany({
        where: {
          id: verification.id,
          consumedAt: null,
          tokenHash: tokenHash(input.reset_token),
          codeExpiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (current.count !== 1) {
        throw new ConflictException('পাসওয়ার্ড পুনঃনির্ধারণের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
      }
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await hash(input.password, 12) },
      });
    });
    return { message: 'আপনার পাসওয়ার্ড হালনাগাদ করা হয়েছে।' };
  }

  async issueInitialAdminInvite(mosqueId: string) {
    const adminMembership = await this.prisma.membership.findFirst({
      where: { mosqueId, role: { key: 'MOSQUE_ADMIN' }, status: 'INVITED' },
      include: {
        user: { select: { id: true, email: true, name: true, disabledAt: true } },
        mosque: { select: { slug: true } },
      },
    });
    if (!adminMembership || !adminMembership.user.disabledAt) {
      throw new ConflictException('এই মসজিদে কোনো অপেক্ষমাণ প্রাথমিক প্রশাসক নেই।');
    }

    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction(async (tx) => {
      await tx.authVerification.updateMany({
        where: {
          purpose: 'INITIAL_ADMIN_INVITE',
          mosqueId,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      await tx.authVerification.create({
        data: {
          purpose: 'INITIAL_ADMIN_INVITE',
          email: adminMembership.user.email,
          mosqueId,
          name: adminMembership.user.name,
          codeExpiresAt: expiresAt,
          tokenHash: tokenHash(token),
        },
      });
    });
    return {
      token,
      mosqueSlug: adminMembership.mosque.slug,
      email: adminMembership.user.email,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async verifyInitialAdminInvite(input: AdminInviteDto) {
    const verification = await this.findInitialAdminInvite(input.mosque_slug, input.token);
    return {
      mosqueName: verification.mosque.name,
      mosqueSlug: verification.mosque.slug,
      email: verification.email,
      name: verification.name,
      expiresAt: verification.codeExpiresAt.toISOString(),
    };
  }

  async acceptInitialAdminInvite(input: AdminInviteAcceptDto) {
    const verification = await this.findInitialAdminInvite(input.mosque_slug, input.token);
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.authVerification.updateMany({
        where: {
          id: verification.id,
          purpose: 'INITIAL_ADMIN_INVITE',
          tokenHash: tokenHash(input.token),
          consumedAt: null,
          codeExpiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (current.count !== 1) throw new ConflictException('এই আমন্ত্রণটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');

      const user = await tx.user.findUnique({
        where: { email: verification.email },
        select: { id: true, disabledAt: true },
      });
      if (!user?.disabledAt) throw new ConflictException('এই আমন্ত্রণটি আর উপলব্ধ নয়।');
      const membership = await tx.membership.findUnique({
        where: { userId_mosqueId: { userId: user.id, mosqueId: verification.mosqueId! } },
        select: { id: true, status: true, role: { select: { key: true } } },
      });
      if (!membership || membership.status !== 'INVITED' || membership.role.key !== 'MOSQUE_ADMIN') {
        throw new ConflictException('এই আমন্ত্রণটি আর উপলব্ধ নয়।');
      }
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await hash(input.password, 12), disabledAt: null },
      });
      await tx.membership.update({
        where: { id: membership.id },
        data: { status: 'ACTIVE' },
      });
    });
    return { message: 'আপনার মসজিদ প্রশাসক অ্যাকাউন্ট প্রস্তুত। এগিয়ে যেতে সাইন ইন করুন।' };
  }

  async login(input: LoginDto) {
    const email = normalizeEmail(input.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { status: 'ACTIVE', mosque: { isSuspended: false } },
          include: { mosque: true, role: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });
    if (!user || user.disabledAt || !(await compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।');
    }
    if (user.twoFactorEnabledAt && !verifyStoredTotp(user.twoFactorSecretCipher, input.otp)) {
      throw new UnauthorizedException('অথেনটিকেটর কোড সঠিক নয় অথবা এর মেয়াদ শেষ হয়েছে।');
    }

    if (user.isPlatformAdmin) {
      const claims: AccessTokenClaims = { sub: user.id, isPlatformAdmin: true };
      return this.createSession(user, claims, null);
    }

    const matchingMembership = input.mosqueSlug
      ? user.memberships.find((item) => item.mosque.slug === input.mosqueSlug!.trim().toLowerCase())
      : user.memberships.length === 1
        ? user.memberships[0]
        : null;
    if (!matchingMembership && user.memberships.length > 1 && !input.mosqueSlug) {
      throw new ConflictException({
        code: 'MOSQUE_SELECTION_REQUIRED',
        message: 'চালিয়ে যেতে একটি মসজিদ নির্বাচন করুন।',
      });
    }
    if (!matchingMembership) {
      throw new UnauthorizedException('এই মসজিদের জন্য সক্রিয় সদস্যপদ পাওয়া যায়নি।');
    }

    const claims: AccessTokenClaims = {
      sub: user.id,
      isPlatformAdmin: false,
      mosqueId: matchingMembership.mosqueId,
      mosqueSlug: matchingMembership.mosque.slug,
      membershipId: matchingMembership.id,
      roleKey: matchingMembership.role.key,
    };
    return this.createSession(user, claims, matchingMembership);
  }

  async accountProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phone: true, address: true, photoUrl: true },
    });
    if (!user) throw new NotFoundException('অ্যাকাউন্ট পাওয়া যায়নি।');
    return user;
  }

  async updateAccountProfile(userId: string, input: UpdateAccountProfileDto) {
    if (!Object.keys(input).length) throw new ConflictException('হালনাগাদ করার জন্য অন্তত একটি তথ্য দিন।');
    const email = input.email ? normalizeEmail(input.email) : undefined;
    if (email) {
      const existing = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing && existing.id !== userId) throw new ConflictException('এই ইমেইলটি ইতোমধ্যে ব্যবহার করা হয়েছে।');
    }
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(email ? { email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
          ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl.trim() || null } : {}),
        },
        select: { id: true, name: true, email: true, phone: true, address: true, photoUrl: true },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) throw new ConflictException('এই ইমেইলটি ইতোমধ্যে ব্যবহার করা হয়েছে।');
      throw error;
    }
  }

  async twoFactorStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabledAt: true },
    });
    if (!user) throw new NotFoundException('অ্যাকাউন্ট পাওয়া যায়নি।');
    return { enabled: user.twoFactorEnabledAt !== null };
  }

  async setupTwoFactor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, twoFactorEnabledAt: true, twoFactorSecretCipher: true },
    });
    if (!user) throw new NotFoundException('অ্যাকাউন্ট পাওয়া যায়নি।');
    if (user.twoFactorEnabledAt) throw new ConflictException('টু-ফ্যাক্টর অথেনটিকেশন ইতোমধ্যে চালু আছে।');

    const secret = user.twoFactorSecretCipher
      ? decryptSecret(user.twoFactorSecretCipher)
      : generateTotpSecret();
    if (!user.twoFactorSecretCipher) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { twoFactorSecretCipher: encryptSecret(secret) },
      });
    }
    const issuer = 'স্মার্ট মসজিদ এআই';
    const label = encodeURIComponent(`${issuer}:${user.email}`);
    const query = new URLSearchParams({
      secret,
      issuer,
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
    return { secret, otpauthUrl: `otpauth://totp/${label}?${query.toString()}` };
  }

  async confirmTwoFactor(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabledAt: true, twoFactorSecretCipher: true },
    });
    if (!user) throw new NotFoundException('অ্যাকাউন্ট পাওয়া যায়নি।');
    if (user.twoFactorEnabledAt) throw new ConflictException('টু-ফ্যাক্টর অথেনটিকেশন ইতোমধ্যে চালু আছে।');
    if (!verifyStoredTotp(user.twoFactorSecretCipher, code)) {
      throw new ConflictException('অথেনটিকেটর কোড সঠিক নয় অথবা এর মেয়াদ শেষ হয়েছে।');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabledAt: new Date() },
    });
    return { enabled: true };
  }

  async disableTwoFactor(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabledAt: true, twoFactorSecretCipher: true },
    });
    if (!user) throw new NotFoundException('অ্যাকাউন্ট পাওয়া যায়নি।');
    if (!user.twoFactorEnabledAt || !verifyStoredTotp(user.twoFactorSecretCipher, code)) {
      throw new ConflictException('অথেনটিকেটর কোড সঠিক নয় অথবা এর মেয়াদ শেষ হয়েছে।');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecretCipher: null, twoFactorEnabledAt: null },
    });
    return { enabled: false };
  }

  private passwordResetPurpose(platformOnly: boolean) {
    return platformOnly ? 'PLATFORM_PASSWORD_RESET' : 'MEMBER_PASSWORD_RESET';
  }

  private async createVerification(purpose: VerificationPurpose, email: string, name: string) {
    const recent = await this.prisma.authVerification.findFirst({
      where: {
        purpose,
        email,
        mosqueId: null,
        createdAt: { gt: new Date(Date.now() - 60_000) },
      },
      select: { id: true },
    });
    if (recent) throw new ConflictException('আরেকটি যাচাইকরণ কোড অনুরোধ করার আগে এক মিনিট অপেক্ষা করুন।');

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.email.sendVerificationCode(email, name, code);
    await this.prisma.authVerification.create({
      data: {
        purpose,
        email,
        name,
        codeHash: await hash(code, 10),
        codeExpiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
  }

  private async verifyCode(purpose: VerificationPurpose, email: string, code: string) {
    const verification = await this.latestVerification(purpose, email);
    if (
      !verification ||
      !verification.codeHash ||
      verification.verifiedAt ||
      verification.codeExpiresAt <= new Date() ||
      verification.attempts >= 5
    ) {
      throw new ConflictException('যাচাইকরণ কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }
    await this.prisma.authVerification.update({
      where: { id: verification.id },
      data: { attempts: { increment: 1 } },
    });
    if (!(await compare(code, verification.codeHash))) {
      throw new ConflictException('যাচাইকরণ কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }

    const token = randomBytes(32).toString('hex');
    await this.prisma.authVerification.update({
      where: { id: verification.id },
      data: { verifiedAt: new Date(), tokenHash: tokenHash(token) },
    });
    return { reset_token: token };
  }

  private async latestVerification(purpose: VerificationPurpose, email: string) {
    return this.prisma.authVerification.findFirst({
      where: { purpose, email, mosqueId: null, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async findInitialAdminInvite(slug: string, token: string) {
    const verification = await this.prisma.authVerification.findFirst({
      where: {
        purpose: 'INITIAL_ADMIN_INVITE',
        tokenHash: tokenHash(token),
        consumedAt: null,
        codeExpiresAt: { gt: new Date() },
        mosque: { slug: slug.trim().toLowerCase() },
      },
      include: { mosque: { select: { name: true, slug: true } } },
    });
    const mosque = verification?.mosque;
    if (!verification || !verification.mosqueId || !mosque || !verification.name) {
      throw new NotFoundException('এই আমন্ত্রণটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }
    return { ...verification, mosque };
  }

  private async createSession(
    user: { id: string; name: string; email: string },
    claims: AccessTokenClaims,
    membership: {
      id: string;
      mosqueId: string;
      mosque: { id: string; slug: string; name: string };
      role: { key: string; name: string; permissions: string[] };
    } | null,
  ) {
    return {
      accessToken: await this.jwt.signAsync(claims, { expiresIn: '8h' }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isPlatformAdmin: claims.isPlatformAdmin,
        membership: membership
          ? {
              id: membership.id,
              mosqueId: membership.mosqueId,
              mosqueSlug: membership.mosque.slug,
              mosqueName: membership.mosque.name,
              role: membership.role.key,
              roleName: membership.role.name,
              permissions: membership.role.permissions,
            }
          : null,
      },
    };
  }
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function verifyStoredTotp(secretCipher: string | null, code?: string) {
  return Boolean(secretCipher && code && verifyTotp(decryptSecret(secretCipher), code));
}

function isUniqueConstraintError(error: unknown): error is { code: string } {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002');
}

function isValidToken(
  verification: {
    verifiedAt: Date | null;
    consumedAt: Date | null;
    codeExpiresAt: Date;
    tokenHash: string | null;
  } | null,
  token: string,
) {
  return Boolean(
    verification?.verifiedAt &&
    !verification.consumedAt &&
    verification.codeExpiresAt > new Date() &&
    verification.tokenHash === tokenHash(token),
  );
}
