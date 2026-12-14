import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AddMemberDto } from './dto/add-member.dto';
import { ChangeMemberRoleDto, CreateRoleDto } from './dto/role.dto';
import { UpdateMosqueStatusDto } from './dto/update-mosque-status.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthEmailService } from '../auth/email.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { writeAudit } from '../common/audit';
import { encryptSecret } from '../common/secret-cipher';
import { CreateMosqueDto } from './dto/create-mosque.dto';
import { UpdateMosqueProfileDto } from './dto/update-mosque-profile.dto';
import {
  MosqueRegistrationCodeDto,
  MosqueRegistrationDto,
  MosqueRegistrationVerificationDto,
} from './dto/mosque-registration.dto';

const SYSTEM_ROLES = [
  { key: 'MOSQUE_ADMIN', name: 'মসজিদ প্রশাসক', permissions: ['*'] },
  {
    key: 'TREASURER',
    name: 'কোষাধ্যক্ষ',
    permissions: [
      'donations:read', 'donations:create', 'donations:update', 'donations:reports',
      'expenses:read', 'expenses:create', 'expenses:update', 'expenses:delete',
      'assets:read', 'reports:read',
    ],
  },
  {
    key: 'IMAM',
    name: 'ইমাম',
    permissions: ['prayer-schedule:read', 'prayer-schedule:update', 'events:read', 'events:create'],
  },
  {
    key: 'EVENT_MANAGER',
    name: 'অনুষ্ঠান ব্যবস্থাপক',
    permissions: ['events:read', 'events:create', 'events:update', 'volunteers:read'],
  },
  {
    key: 'VOLUNTEER_COORDINATOR',
    name: 'স্বেচ্ছাসেবক সমন্বয়ক',
    permissions: ['volunteers:read', 'volunteers:create', 'volunteers:update', 'events:read'],
  },
  { key: 'MEMBER', name: 'Member', permissions: ['events:read', 'prayer-schedule:read'] },
];

const ALLOWED_PERMISSIONS = new Set([
  'mosque:profile:update',
  'members:read', 'members:create', 'members:update', 'roles:manage',
  'donations:read', 'donations:create', 'donations:update', 'donations:reports',
  'expenses:read', 'expenses:create', 'expenses:update', 'expenses:delete',
  'assets:read', 'assets:create', 'assets:update',
  'events:read', 'events:create', 'events:update',
  'volunteers:read', 'volunteers:create', 'volunteers:update',
  'prayer-schedule:read', 'prayer-schedule:update',
  'payments:configure', 'reports:read',
]);

@Injectable()
export class MosquesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: AuthEmailService,
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  async sendRegistrationCode(input: MosqueRegistrationCodeDto) {
    const email = normalizeEmail(input.email);
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingUser) {
      throw new ConflictException('এই ইমেইলটি ইতোমধ্যে নিবন্ধিত। বদলে সাইন ইন করুন।');
    }

    const recent = await this.prisma.authVerification.findFirst({
      where: {
        purpose: 'MOSQUE_REGISTRATION',
        email,
        mosqueId: null,
        createdAt: { gt: new Date(Date.now() - 60_000) },
      },
      select: { id: true },
    });
    if (recent) {
      throw new ConflictException('আরেকটি যাচাইকরণ কোড অনুরোধ করার আগে এক মিনিট অপেক্ষা করুন।');
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.email.sendVerificationCode(email, input.name.trim(), code);
    await this.prisma.authVerification.create({
      data: {
        purpose: 'MOSQUE_REGISTRATION',
        email,
        name: input.name.trim(),
        codeHash: await hash(code, 10),
        codeExpiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
    return { message: 'আপনার ইমেইলে একটি যাচাইকরণ কোড পাঠানো হয়েছে।' };
  }

  async verifyRegistrationCode(input: MosqueRegistrationVerificationDto) {
    const email = normalizeEmail(input.email);
    const verification = await this.prisma.authVerification.findFirst({
      where: {
        purpose: 'MOSQUE_REGISTRATION',
        email,
        mosqueId: null,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (
      !verification
      || !verification.codeHash
      || verification.verifiedAt
      || verification.codeExpiresAt <= new Date()
      || verification.attempts >= 5
    ) {
      throw new ConflictException('যাচাইকরণ কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }

    const attempt = await this.prisma.authVerification.updateMany({
      where: {
        id: verification.id,
        verifiedAt: null,
        consumedAt: null,
        attempts: { lt: 5 },
        codeExpiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1 || !(await compare(input.otp, verification.codeHash))) {
      throw new ConflictException('যাচাইকরণ কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }

    const token = randomBytes(32).toString('hex');
    const verified = await this.prisma.authVerification.updateMany({
      where: {
        id: verification.id,
        verifiedAt: null,
        consumedAt: null,
        codeExpiresAt: { gt: new Date() },
      },
      data: { verifiedAt: new Date(), tokenHash: tokenHash(token) },
    });
    if (verified.count !== 1) {
      throw new ConflictException('যাচাইকরণ কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }
    return { registration_token: token };
  }

  async registerMosque(input: MosqueRegistrationDto) {
    const email = normalizeEmail(input.email);
    const verification = await this.prisma.authVerification.findFirst({
      where: {
        purpose: 'MOSQUE_REGISTRATION',
        email,
        mosqueId: null,
        tokenHash: tokenHash(input.registration_token),
        verifiedAt: { not: null },
        consumedAt: null,
        codeExpiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!verification) {
      throw new ConflictException('নিবন্ধনের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
    }

    const passwordHash = await hash(input.password, 12);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.authVerification.updateMany({
          where: {
            id: verification.id,
            tokenHash: tokenHash(input.registration_token),
            verifiedAt: { not: null },
            consumedAt: null,
            codeExpiresAt: { gt: new Date() },
          },
          data: { consumedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new ConflictException('নিবন্ধনের অনুরোধটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।');
        }

        const user = await tx.user.create({
          data: {
            email,
            name: input.name.trim(),
            passwordHash,
            phone: input.phone?.trim() || null,
          },
          select: { id: true, name: true, email: true },
        });
        const slug = await this.availableMosqueSlug(tx, input.mosqueName);
        const mosque = await tx.mosque.create({
          data: {
            slug,
            name: input.mosqueName.trim(),
            address: input.address.trim(),
            city: input.city.trim(),
            phone: input.phone?.trim() || null,
            email,
            isPublished: false,
          },
          select: { id: true, slug: true, name: true },
        });
        const adminRole = await this.createSystemRoles(tx, mosque.id);
        const membership = await tx.membership.create({
          data: {
            userId: user.id,
            mosqueId: mosque.id,
            roleId: adminRole.id,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        await this.createDefaultDonationFunds(tx, mosque.id);
        await writeAudit(tx, {
          userId: user.id,
          membershipId: membership.id,
          mosqueId: mosque.id,
          action: 'mosque.self_registered',
          entity: 'Mosque',
          entityId: mosque.id,
          details: { slug: mosque.slug },
        });
        return { mosque, user };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('এই তথ্যসহ একটি অ্যাকাউন্ট অথবা মসজিদ ইতোমধ্যে আছে।');
      }
      throw error;
    }
  }

  async listPublic(query: string | undefined, city: string | undefined, lat?: number, lng?: number) {
    const mosques = await this.prisma.mosque.findMany({
      where: {
        isPublished: true,
        isSuspended: false,
        ...(city ? { city: { contains: city.trim(), mode: 'insensitive' } } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query.trim(), mode: 'insensitive' } },
                { address: { contains: query.trim(), mode: 'insensitive' } },
                { city: { contains: query.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        slug: true,
        name: true,
        address: true,
        city: true,
        phone: true,
        latitude: true,
        longitude: true,
      },
      take: 100,
    });

    const withDistance = mosques.map((mosque) => ({
      ...mosque,
      distanceKm: lat !== undefined && lng !== undefined &&
        mosque.latitude !== null && mosque.longitude !== null
        ? distanceKm(lat, lng, mosque.latitude, mosque.longitude)
        : null,
    }));

    return withDistance
      .sort((left, right) => {
        if (left.distanceKm === null) return right.distanceKm === null ? 0 : 1;
        if (right.distanceKm === null) return -1;
        return left.distanceKm - right.distanceKm;
      })
      .slice(0, 30);
  }

  async getPublicProfile(slug: string) {
    const platformFeatures = await this.platformSettings.getFeatures();
    const mosque = await this.prisma.mosque.findFirst({
      where: { slug, isPublished: true, isSuspended: false },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        address: true,
        city: true,
        country: true,
        latitude: true,
        longitude: true,
        phone: true,
        email: true,
        website: true,
        timeZone: true,
        sslCommerzEnabled: true,
        onlinePaymentsEnabled: true,
        aiAssistantEnabled: true,
        supportImageUrl: true,
        donationFunds: {
          where: { isActive: true },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        },
        prayerSchedules: {
          where: { date: { gte: startOfTodayInDhaka() } },
          orderBy: { date: 'asc' },
          take: 7,
          select: {
            date: true,
            fajrJamaat: true,
            dhuhrJamaat: true,
            asrJamaat: true,
            maghribJamaat: true,
            ishaJamaat: true,
            jummahJamaat: true,
            notes: true,
          },
        },
        events: {
          where: { isPublished: true, startsAt: { gte: new Date() } },
          orderBy: { startsAt: 'asc' },
          take: 5,
          select: { id: true, title: true, description: true, location: true, startsAt: true, endsAt: true },
        },
      },
    });
    if (!mosque) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
    return {
      ...mosque,
      sslCommerzEnabled: mosque.sslCommerzEnabled
        && mosque.onlinePaymentsEnabled
        && platformFeatures.onlinePaymentsEnabled,
      aiAssistantEnabled: mosque.aiAssistantEnabled && platformFeatures.aiAssistantEnabled,
      supportImageUrl: mosque.supportImageUrl || platformFeatures.supportImageUrl,
    };
  }

  async getTenantFeatures(mosqueId: string) {
    const mosque = await this.prisma.mosque.findUnique({
      where: { id: mosqueId },
      select: { onlinePaymentsEnabled: true },
    });
    if (!mosque) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
    return mosque;
  }

  async listPlatformMosques() {
    return this.prisma.mosque.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        isPublished: true,
        isSuspended: true,
        onlinePaymentsEnabled: true,
        aiAssistantEnabled: true,
        createdAt: true,
        memberships: {
          where: { role: { key: 'MOSQUE_ADMIN' } },
          take: 1,
          select: {
            status: true,
            user: { select: { name: true, email: true } },
          },
        },
        _count: { select: { memberships: true, donations: true } },
      },
    });
  }

  async updatePlatformStatus(
    mosqueId: string,
    platformUserId: string,
    input: UpdateMosqueStatusDto,
  ) {
    if (input.isPublished === undefined && input.isSuspended === undefined) {
      throw new ConflictException('অন্তত একটি মসজিদ স্ট্যাটাসের তথ্য দিতে হবে।');
    }
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.mosque.findUnique({
        where: { id: mosqueId },
        select: { id: true },
      });
      if (!current) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
      const mosque = await tx.mosque.update({
        where: { id: mosqueId },
        data: input,
        select: {
          id: true, slug: true, name: true, isPublished: true, isSuspended: true,
        },
      });
      await writeAudit(tx, {
        userId: platformUserId,
        mosqueId,
        action: 'mosque.platform_status.updated',
        entity: 'Mosque',
        entityId: mosqueId,
        details: {
          isPublished: input.isPublished ?? null,
          isSuspended: input.isSuspended ?? null,
        },
      });
      return mosque;
    });
  }

  async createMosque(input: CreateMosqueDto, platformUserId: string) {
    const adminEmail = input.initialAdminEmail.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email: adminEmail } });
    if (existingUser?.disabledAt) {
      throw new ConflictException('প্রাথমিক প্রশাসক অ্যাকাউন্টটি নিষ্ক্রিয়।');
    }
    if (existingUser?.isPlatformAdmin) {
      throw new ConflictException('একজন প্ল্যাটফর্ম প্রশাসককে মসজিদ প্রশাসক হিসেবে নিযুক্ত করা যাবে না।');
    }

    const passwordHash = existingUser ? undefined : await hash(randomBytes(32).toString('hex'), 12);
    const passwordCipher = input.sslCommerzStorePassword
      ? encryptSecret(input.sslCommerzStorePassword)
      : undefined;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const mosque = await tx.mosque.create({
          data: {
            slug: input.slug.trim().toLowerCase(),
            name: input.name.trim(),
            address: input.address.trim(),
            city: input.city.trim(),
            description: input.description?.trim(),
            latitude: input.latitude,
            longitude: input.longitude,
            phone: input.phone,
            email: input.email?.trim().toLowerCase(),
            website: input.website,
            isPublished: input.publishImmediately ?? false,
            sslCommerzEnabled: Boolean(input.sslCommerzStoreId && passwordCipher),
            sslCommerzSandbox: input.sslCommerzSandbox ?? true,
            sslCommerzStoreId: input.sslCommerzStoreId?.trim(),
            sslCommerzPasswordCipher: passwordCipher,
          },
          select: { id: true, slug: true, name: true, city: true, isPublished: true },
        });

        const adminRole = await this.createSystemRoles(tx, mosque.id);
        const admin = existingUser
          ? existingUser
          : await tx.user.create({
              data: {
                email: adminEmail,
                name: input.initialAdminName.trim(),
                passwordHash: passwordHash!,
                disabledAt: new Date(),
              },
            });

        const membership = await tx.membership.create({
          data: {
            userId: admin.id,
            mosqueId: mosque.id,
            roleId: adminRole.id,
            status: existingUser ? 'ACTIVE' : 'INVITED',
          },
          select: { id: true },
        });
        await this.createDefaultDonationFunds(tx, mosque.id);
        await writeAudit(tx, {
          userId: platformUserId,
          mosqueId: mosque.id,
          action: 'mosque.created',
          entity: 'Mosque',
          entityId: mosque.id,
          details: { slug: mosque.slug, adminUserId: admin.id },
        });
        return {
          ...mosque,
          initialAdminMembershipId: membership.id,
          initialAdminSetupPending: !existingUser,
        };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('এই ঠিকানা-পরিচিতি বা সদস্যপদসহ একটি মসজিদ ইতোমধ্যে আছে।');
      }
      throw error;
    }
  }

  private async createSystemRoles(tx: Prisma.TransactionClient, mosqueId: string) {
    await tx.role.createMany({
      data: SYSTEM_ROLES.map((role) => ({
        mosqueId,
        key: role.key,
        name: role.name,
        permissions: role.permissions,
        isSystem: true,
      })),
    });
    return tx.role.findUniqueOrThrow({
      where: { mosqueId_key: { mosqueId, key: 'MOSQUE_ADMIN' } },
    });
  }

  private async createDefaultDonationFunds(tx: Prisma.TransactionClient, mosqueId: string) {
    await tx.donationFund.createMany({
      data: [
        { mosqueId, name: 'সাধারণ তহবিল' },
        { mosqueId, name: 'যাকাত' },
        { mosqueId, name: 'সাদাকাহ' },
      ],
    });
  }

  private async availableMosqueSlug(tx: Prisma.TransactionClient, name: string) {
    const base = slugify(name) || `mosque-${randomBytes(4).toString('hex')}`;
    let slug = base;
    let suffix = 1;
    while (await tx.mosque.findUnique({ where: { slug }, select: { id: true } })) {
      suffix += 1;
      slug = `${base}-${suffix}`;
    }
    return slug;
  }

  async updateProfile(
    mosqueId: string,
    userId: string,
    membershipId: string,
    input: UpdateMosqueProfileDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.mosque.update({
        where: { id: mosqueId },
        data: {
          ...input,
          email: input.email?.trim().toLowerCase(),
        },
        select: {
          id: true, slug: true, name: true, description: true, address: true,
          city: true, latitude: true, longitude: true, phone: true, email: true, website: true,
        },
      });
      await writeAudit(tx, {
        mosqueId,
        userId,
        membershipId,
        action: 'mosque.profile.updated',
        entity: 'Mosque',
        entityId: mosqueId,
      });
      return updated;
    });
  }

  async listMembers(mosqueId: string) {
    return this.prisma.membership.findMany({
      where: { mosqueId },
      orderBy: { joinedAt: 'desc' },
      select: {
        id: true,
        status: true,
        joinedAt: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        role: { select: { id: true, key: true, name: true, permissions: true } },
      },
    });
  }

  async listRoles(mosqueId: string) {
    return this.prisma.role.findMany({
      where: { mosqueId },
      orderBy: { name: 'asc' },
      select: { id: true, key: true, name: true, permissions: true, isSystem: true },
    });
  }

  async addMember(
    mosqueId: string,
    userId: string,
    actorMembershipId: string,
    input: AddMemberDto,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { mosqueId_key: { mosqueId, key: input.roleKey.trim().toUpperCase() } },
      select: { id: true, key: true },
    });
    if (!role) throw new NotFoundException('নির্বাচিত মসজিদের ভূমিকাটি নেই।');

    const actor = await this.prisma.membership.findUnique({
      where: { id: actorMembershipId },
      select: { role: { select: { key: true, permissions: true } } },
    });
    if (role.key === 'MOSQUE_ADMIN' && actor?.role.key !== 'MOSQUE_ADMIN') {
      throw new ConflictException('শুধু মসজিদ প্রশাসকই প্রশাসক ভূমিকা দিতে পারেন।');
    }

    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing?.disabledAt) throw new ConflictException('এই অ্যাকাউন্টটি নিষ্ক্রিয়।');
    const passwordHash = existing ? undefined : await hash(input.password, 12);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = existing ?? await tx.user.create({
          data: { email, name: input.name.trim(), passwordHash: passwordHash! },
        });
        const membership = await tx.membership.create({
          data: { userId: user.id, mosqueId, roleId: role.id },
          select: {
            id: true,
            status: true,
            joinedAt: true,
            user: { select: { id: true, name: true, email: true } },
            role: { select: { key: true, name: true } },
          },
        });
        await writeAudit(tx, {
          mosqueId,
          userId,
          membershipId: actorMembershipId,
          action: 'membership.created',
          entity: 'Membership',
          entityId: membership.id,
          details: { role: role.key, invitedUserId: user.id },
        });
        return membership;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('এই ব্যবহারকারী ইতোমধ্যে মসজিদের সদস্য।');
      }
      throw error;
    }
  }

  async createRole(
    mosqueId: string,
    userId: string,
    membershipId: string,
    input: CreateRoleDto,
  ) {
    const key = input.key.trim().toUpperCase();
    const permissions = normalizePermissions(input.permissions);
    if (SYSTEM_ROLES.some((role) => role.key === key)) {
      throw new ConflictException('সিস্টেম ভূমিকা কী ব্যবহারের জন্য সংরক্ষিত।');
    }
    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          mosqueId,
          key,
          name: input.name.trim(),
          permissions,
        },
        select: { id: true, key: true, name: true, permissions: true, isSystem: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'role.created',
        entity: 'Role', entityId: role.id,
        details: { key, permissions },
      });
      return role;
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('এই কীসহ একটি ভূমিকা ইতোমধ্যে আছে।');
      }
      throw error;
    });
  }

  async updateMemberRole(
    mosqueId: string,
    userId: string,
    actorMembershipId: string,
    targetMembershipId: string,
    input: ChangeMemberRoleDto,
  ) {
    const role = await this.prisma.role.findUnique({
      where: {
        mosqueId_key: {
          mosqueId,
          key: input.roleKey.trim().toUpperCase(),
        },
      },
      select: { id: true, key: true },
    });
    if (!role) throw new NotFoundException('নির্বাচিত মসজিদের ভূমিকাটি নেই।');
    if (targetMembershipId === actorMembershipId && role.key !== 'MOSQUE_ADMIN') {
      throw new ConflictException('আপনি নিজের মসজিদ প্রশাসক ভূমিকা বাদ দিতে পারেন না।');
    }
    if (role.key === 'MOSQUE_ADMIN') {
      const actor = await this.prisma.membership.findUnique({
        where: { id: actorMembershipId },
        select: { role: { select: { key: true } } },
      });
      if (actor?.role.key !== 'MOSQUE_ADMIN') {
        throw new ConflictException('শুধু মসজিদ প্রশাসকই প্রশাসক ভূমিকা দিতে পারেন।');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.membership.findFirst({
        where: { id: targetMembershipId, mosqueId },
        select: { id: true },
      });
      if (!target) throw new NotFoundException('মসজিদের সদস্য পাওয়া যায়নি।');
      const updated = await tx.membership.update({
        where: { id: target.id },
        data: { roleId: role.id },
        select: {
          id: true,
          user: { select: { id: true, name: true, email: true } },
          role: { select: { key: true, name: true, permissions: true } },
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId: actorMembershipId,
        action: 'membership.role.updated',
        entity: 'Membership', entityId: target.id,
        details: { role: role.key },
      });
      return updated;
    });
  }
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(lat2 - lat1);
  const longitudeDelta = radians(lon2 - lon1);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2))
    * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function startOfTodayInDhaka(): Date {
  const now = new Date();
  const dhakaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${dhakaDate}T00:00:00.000Z`);
}

function normalizePermissions(permissions: string[]) {
  const normalized = [...new Set(permissions.map((permission) => permission.trim()))];
  const invalid = normalized.filter((permission) => !ALLOWED_PERMISSIONS.has(permission));
  if (invalid.length) {
    throw new ConflictException(`অসমর্থিত অনুমতিসমূহ: ${invalid.join(', ')}।`);
  }
  return normalized;
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function slugify(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
