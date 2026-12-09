import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { AccessTokenClaims } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(input: LoginDto) {
    const email = input.email.trim().toLowerCase();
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
        message: 'Enter the mosque workspace slug to choose your active membership.',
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
