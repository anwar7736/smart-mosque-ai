import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenClaims } from './auth.types';
import { AuthEmailService } from './email.service';
import { AdminInviteAcceptDto, AdminInviteDto } from './dto/admin-invite.dto';
import { EmailOnlyDto, EmailVerificationDto, PasswordResetDto } from './dto/email-verification.dto';
import { LoginDto } from './dto/login.dto';
import { TenantOptionsDto } from './dto/tenant-options.dto';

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
      throw new UnauthorizedException('Email or password is incorrect.');
    }

    return {
      mosques: user.memberships.map(({ mosque, role }) => ({
        name: mosque.name,
        slug: mosque.slug,
        role: role.key,
      })),
    };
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
    return { message: 'If the account is eligible, a verification code has been sent.' };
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
      throw new ConflictException('The password reset request is invalid or expired.');
    }
    if (!verification) throw new ConflictException('The password reset request is invalid or expired.');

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
    if (!user) throw new ConflictException('The password reset request is invalid or expired.');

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
        throw new ConflictException('The password reset request is invalid or expired.');
      }
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await hash(input.password, 12) },
      });
    });
    return { message: 'Your password has been updated.' };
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
      throw new ConflictException('This mosque does not have a pending initial administrator.');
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
      if (current.count !== 1) throw new ConflictException('This invitation is invalid or expired.');

      const user = await tx.user.findUnique({
        where: { email: verification.email },
        select: { id: true, disabledAt: true },
      });
      if (!user?.disabledAt) throw new ConflictException('This invitation is no longer available.');
      const membership = await tx.membership.findUnique({
        where: { userId_mosqueId: { userId: user.id, mosqueId: verification.mosqueId! } },
        select: { id: true, status: true, role: { select: { key: true } } },
      });
      if (!membership || membership.status !== 'INVITED' || membership.role.key !== 'MOSQUE_ADMIN') {
        throw new ConflictException('This invitation is no longer available.');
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
    return { message: 'Your mosque administrator account is ready. Sign in to continue.' };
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
      throw new UnauthorizedException('Email or password is incorrect.');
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
        message: 'Choose a mosque workspace to continue.',
      });
    }
    if (!matchingMembership) {
      throw new UnauthorizedException('No active membership was found for this mosque.');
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
    if (recent) throw new ConflictException('Wait one minute before requesting another verification code.');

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
      throw new ConflictException('The verification code is invalid or expired.');
    }
    await this.prisma.authVerification.update({
      where: { id: verification.id },
      data: { attempts: { increment: 1 } },
    });
    if (!(await compare(code, verification.codeHash))) {
      throw new ConflictException('The verification code is invalid or expired.');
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
      throw new NotFoundException('This invitation is invalid or expired.');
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
