import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AddMemberDto } from './dto/add-member.dto';
import { ChangeMemberRoleDto, CreateRoleDto } from './dto/role.dto';
import { UpdateMosqueStatusDto } from './dto/update-mosque-status.dto';
import { PrismaService } from '../prisma/prisma.service';
import { writeAudit } from '../common/audit';
import { encryptSecret } from '../common/secret-cipher';
import { CreateMosqueDto } from './dto/create-mosque.dto';
import { UpdateMosqueProfileDto } from './dto/update-mosque-profile.dto';

const SYSTEM_ROLES = [
  { key: 'MOSQUE_ADMIN', name: 'Mosque Administrator', permissions: ['*'] },
  {
    key: 'TREASURER',
    name: 'Treasurer',
    permissions: [
      'donations:read', 'donations:create', 'donations:update', 'donations:reports',
      'expenses:read', 'expenses:create', 'expenses:update', 'expenses:delete',
      'assets:read', 'reports:read',
    ],
  },
  {
    key: 'IMAM',
    name: 'Imam',
    permissions: ['prayer-schedule:read', 'prayer-schedule:update', 'events:read', 'events:create'],
  },
  {
    key: 'EVENT_MANAGER',
    name: 'Event Manager',
    permissions: ['events:read', 'events:create', 'events:update', 'volunteers:read'],
  },
  {
    key: 'VOLUNTEER_COORDINATOR',
    name: 'Volunteer Coordinator',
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
  constructor(private readonly prisma: PrismaService) {}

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
    if (!mosque) throw new NotFoundException('Mosque not found.');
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
      throw new ConflictException('At least one mosque status field must be provided.');
    }
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.mosque.findUnique({
        where: { id: mosqueId },
        select: { id: true },
      });
      if (!current) throw new NotFoundException('Mosque not found.');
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
      throw new ConflictException('The initial admin account is disabled.');
    }
    if (existingUser?.isPlatformAdmin) {
      throw new ConflictException('A platform administrator cannot be assigned as a mosque administrator.');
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

        await tx.role.createMany({
          data: SYSTEM_ROLES.map((role) => ({
            mosqueId: mosque.id,
            key: role.key,
            name: role.name,
            permissions: role.permissions,
            isSystem: true,
          })),
        });
        const adminRole = await tx.role.findUniqueOrThrow({
          where: { mosqueId_key: { mosqueId: mosque.id, key: 'MOSQUE_ADMIN' } },
        });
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
        await tx.donationFund.createMany({
          data: [
            { mosqueId: mosque.id, name: 'General Fund' },
            { mosqueId: mosque.id, name: 'Zakat' },
            { mosqueId: mosque.id, name: 'Sadaqah' },
          ],
        });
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
        throw new ConflictException('A mosque with this slug or membership already exists.');
      }
      throw error;
    }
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
    if (!role) throw new NotFoundException('The selected mosque role does not exist.');

    const actor = await this.prisma.membership.findUnique({
      where: { id: actorMembershipId },
      select: { role: { select: { key: true, permissions: true } } },
    });
    if (role.key === 'MOSQUE_ADMIN' && actor?.role.key !== 'MOSQUE_ADMIN') {
      throw new ConflictException('Only a mosque administrator can grant the administrator role.');
    }

    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing?.disabledAt) throw new ConflictException('This account is disabled.');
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
        throw new ConflictException('This user is already a member of the mosque.');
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
      throw new ConflictException('System role keys are reserved.');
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
        throw new ConflictException('A role with this key already exists.');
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
    if (!role) throw new NotFoundException('The selected mosque role does not exist.');
    if (targetMembershipId === actorMembershipId && role.key !== 'MOSQUE_ADMIN') {
      throw new ConflictException('You cannot remove your own mosque administrator role.');
    }
    if (role.key === 'MOSQUE_ADMIN') {
      const actor = await this.prisma.membership.findUnique({
        where: { id: actorMembershipId },
        select: { role: { select: { key: true } } },
      });
      if (actor?.role.key !== 'MOSQUE_ADMIN') {
        throw new ConflictException('Only a mosque administrator can grant the administrator role.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.membership.findFirst({
        where: { id: targetMembershipId, mosqueId },
        select: { id: true },
      });
      if (!target) throw new NotFoundException('Mosque member not found.');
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
    throw new ConflictException(`Unsupported permissions: ${invalid.join(', ')}.`);
  }
  return normalized;
}
