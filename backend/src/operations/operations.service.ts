import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, VolunteerAssignmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { writeAudit } from '../common/audit';
import {
  AssignmentStatusDto,
  CreateAssetDto,
  CreateEventDto,
  CreateExpenseDto,
  CreateVolunteerAssignmentDto,
  CreateVolunteerDto,
  UpdateAssetDto,
  UpdateEventDto,
  UpdateExpenseDto,
  UpsertPrayerScheduleDto,
} from './dto/operations.dto';

@Injectable()
export class OperationsService {
  constructor(private readonly prisma: PrismaService) {}

  listExpenses(mosqueId: string) {
    return this.prisma.expense.findMany({
      where: { mosqueId },
      orderBy: { incurredAt: 'desc' },
      take: 200,
    });
  }

  async createExpense(mosqueId: string, userId: string, membershipId: string, input: CreateExpenseDto) {
    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          category: input.category.trim(),
          description: input.description.trim(),
          amount: new Prisma.Decimal(input.amount),
          incurredAt: new Date(input.incurredAt),
          receiptUrl: input.receiptUrl,
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'expense.created',
        entity: 'Expense', entityId: expense.id,
        details: { amount: input.amount, category: input.category },
      });
      return expense;
    });
  }

  async updateExpense(mosqueId: string, userId: string, membershipId: string, id: string, input: UpdateExpenseDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.requireExpense(tx, mosqueId, id);
      const expense = await tx.expense.update({
        where: { id },
        data: {
          ...input,
          ...(input.amount !== undefined ? { amount: new Prisma.Decimal(input.amount) } : {}),
          ...(input.incurredAt ? { incurredAt: new Date(input.incurredAt) } : {}),
          ...(input.category ? { category: input.category.trim() } : {}),
          ...(input.description ? { description: input.description.trim() } : {}),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'expense.updated',
        entity: 'Expense', entityId: id,
      });
      return expense;
    });
  }

  async deleteExpense(mosqueId: string, userId: string, membershipId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.requireExpense(tx, mosqueId, id);
      await tx.expense.delete({ where: { id } });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'expense.deleted',
        entity: 'Expense', entityId: id,
      });
      return { deleted: true };
    });
  }

  listAssets(mosqueId: string) {
    return this.prisma.asset.findMany({
      where: { mosqueId },
      orderBy: { name: 'asc' },
      take: 200,
    });
  }

  async createAsset(mosqueId: string, userId: string, membershipId: string, input: CreateAssetDto) {
    return this.prisma.$transaction(async (tx) => {
      const asset = await tx.asset.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          name: input.name.trim(),
          category: input.category.trim(),
          description: input.description?.trim(),
          location: input.location?.trim(),
          purchaseDate: input.purchaseDate ? new Date(input.purchaseDate) : undefined,
          purchaseValue: input.purchaseValue === undefined
            ? undefined
            : new Prisma.Decimal(input.purchaseValue),
          condition: input.condition?.trim(),
          maintenanceNotes: input.maintenanceNotes?.trim(),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'asset.created',
        entity: 'Asset', entityId: asset.id,
      });
      return asset;
    });
  }

  async updateAsset(mosqueId: string, userId: string, membershipId: string, id: string, input: UpdateAssetDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.asset.findFirst({ where: { id, mosqueId }, select: { id: true } });
      if (!current) throw new NotFoundException('সম্পদ পাওয়া যায়নি।');
      const asset = await tx.asset.update({
        where: { id },
        data: {
          ...input,
          ...(input.purchaseDate ? { purchaseDate: new Date(input.purchaseDate) } : {}),
          ...(input.purchaseValue !== undefined ? { purchaseValue: new Prisma.Decimal(input.purchaseValue) } : {}),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'asset.updated',
        entity: 'Asset', entityId: id,
      });
      return asset;
    });
  }

  listEvents(mosqueId: string) {
    return this.prisma.event.findMany({
      where: { mosqueId },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
  }

  async createEvent(mosqueId: string, userId: string, membershipId: string, input: CreateEventDto) {
    const startsAt = new Date(input.startsAt);
    if (input.endsAt && new Date(input.endsAt) < startsAt) {
      throw new BadRequestException('অনুষ্ঠানের শেষ সময় অবশ্যই শুরু সময়ের পরে হতে হবে।');
    }
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          title: input.title.trim(),
          description: input.description?.trim(),
          location: input.location?.trim(),
          startsAt,
          endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'event.created',
        entity: 'Event', entityId: event.id,
      });
      return event;
    });
  }

  async updateEvent(mosqueId: string, userId: string, membershipId: string, id: string, input: UpdateEventDto) {
    const current = await this.prisma.event.findFirst({ where: { id, mosqueId } });
    if (!current) throw new NotFoundException('অনুষ্ঠান পাওয়া যায়নি।');
    const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : current.endsAt;
    if (endsAt && endsAt < startsAt) {
      throw new BadRequestException('অনুষ্ঠানের শেষ সময় অবশ্যই শুরু সময়ের পরে হতে হবে।');
    }
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.update({
        where: { id },
        data: {
          ...input,
          ...(input.title ? { title: input.title.trim() } : {}),
          ...(input.startsAt ? { startsAt } : {}),
          ...(input.endsAt ? { endsAt } : {}),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'event.updated',
        entity: 'Event', entityId: id,
      });
      return event;
    });
  }

  listVolunteers(mosqueId: string) {
    return this.prisma.volunteerProfile.findMany({
      where: { mosqueId },
      orderBy: { name: 'asc' },
      include: { assignments: { orderBy: { startsAt: 'asc' }, take: 20 } },
      take: 200,
    });
  }

  async createVolunteer(mosqueId: string, userId: string, membershipId: string, input: CreateVolunteerDto) {
    if (input.membershipId) {
      const activeMembership = await this.prisma.membership.findFirst({
        where: { id: input.membershipId, mosqueId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!activeMembership) throw new BadRequestException('এই মসজিদে স্বেচ্ছাসেবকের সদস্যপদ সক্রিয় নয়।');
    }
    return this.prisma.$transaction(async (tx) => {
      const volunteer = await tx.volunteerProfile.create({
        data: {
          mosqueId,
          membershipId: input.membershipId,
          name: input.name.trim(),
          phone: input.phone?.trim(),
          email: input.email?.trim().toLowerCase(),
          skills: input.skills?.map((skill) => skill.trim()).filter(Boolean) ?? [],
          availability: input.availability?.trim(),
          notes: input.notes?.trim(),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'volunteer.created',
        entity: 'VolunteerProfile', entityId: volunteer.id,
      });
      return volunteer;
    });
  }

  async assignVolunteer(
    mosqueId: string,
    userId: string,
    membershipId: string,
    input: CreateVolunteerAssignmentDto,
  ) {
    const volunteer = await this.prisma.volunteerProfile.findFirst({
      where: { id: input.volunteerId, mosqueId, isActive: true },
      select: { id: true },
    });
    if (!volunteer) throw new NotFoundException('স্বেচ্ছাসেবক পাওয়া যায়নি।');
    if (input.eventId) {
      const event = await this.prisma.event.findFirst({
        where: { id: input.eventId, mosqueId },
        select: { id: true },
      });
      if (!event) throw new NotFoundException('অনুষ্ঠান পাওয়া যায়নি।');
    }
    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.volunteerAssignment.create({
        data: {
          volunteerId: volunteer.id,
          eventId: input.eventId,
          duty: input.duty.trim(),
          startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'volunteer.assignment.created',
        entity: 'VolunteerAssignment', entityId: assignment.id,
      });
      return assignment;
    });
  }

  async updateAssignment(
    mosqueId: string,
    userId: string,
    membershipId: string,
    id: string,
    input: AssignmentStatusDto,
  ) {
    const assignment = await this.prisma.volunteerAssignment.findFirst({
      where: { id, volunteer: { mosqueId } },
      select: { id: true },
    });
    if (!assignment) throw new NotFoundException('স্বেচ্ছাসেবকের দায়িত্ব পাওয়া যায়নি।');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.volunteerAssignment.update({
        where: { id },
        data: { status: input.status },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'volunteer.assignment.updated',
        entity: 'VolunteerAssignment', entityId: id,
        details: { status: input.status },
      });
      return updated;
    });
  }

  listPrayerSchedules(mosqueId: string, from?: string, to?: string) {
    return this.prisma.prayerSchedule.findMany({
      where: {
        mosqueId,
        ...(from || to
          ? {
              date: {
                ...(from ? { gte: dateOnly(from) } : {}),
                ...(to ? { lte: dateOnly(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { date: 'asc' },
      take: 90,
    });
  }

  async savePrayerSchedule(
    mosqueId: string,
    userId: string,
    membershipId: string,
    input: UpsertPrayerScheduleDto,
  ) {
    const date = dateOnly(input.date);
    return this.prisma.$transaction(async (tx) => {
      const schedule = await tx.prayerSchedule.upsert({
        where: { mosqueId_date: { mosqueId, date } },
        create: {
          mosqueId,
          updatedByMembershipId: membershipId,
          date,
          fajrJamaat: input.fajrJamaat,
          dhuhrJamaat: input.dhuhrJamaat,
          asrJamaat: input.asrJamaat,
          maghribJamaat: input.maghribJamaat,
          ishaJamaat: input.ishaJamaat,
          jummahJamaat: input.jummahJamaat,
          notes: input.notes?.trim(),
        },
        update: {
          updatedByMembershipId: membershipId,
          fajrJamaat: input.fajrJamaat,
          dhuhrJamaat: input.dhuhrJamaat,
          asrJamaat: input.asrJamaat,
          maghribJamaat: input.maghribJamaat,
          ishaJamaat: input.ishaJamaat,
          jummahJamaat: input.jummahJamaat,
          notes: input.notes?.trim(),
        },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'prayer-schedule.updated',
        entity: 'PrayerSchedule', entityId: schedule.id,
        details: { date: input.date },
      });
      return schedule;
    });
  }

  private async requireExpense(tx: Prisma.TransactionClient, mosqueId: string, id: string) {
    const expense = await tx.expense.findFirst({ where: { id, mosqueId }, select: { id: true } });
    if (!expense) throw new NotFoundException('খরচের তথ্য পাওয়া যায়নি।');
  }
}

function dateOnly(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('তারিখ অবশ্যই YYYY-MM-DD বিন্যাসে দিতে হবে।');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('ক্যালেন্ডারের তারিখটি সঠিক নয়।');
  }
  return parsed;
}
