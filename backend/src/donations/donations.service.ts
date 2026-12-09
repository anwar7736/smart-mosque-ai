import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DonationChannel, DonationStatus, PaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { writeAudit } from '../common/audit';
import { CreateDonationDto } from './dto/create-donation.dto';
import { DonationQueryDto } from './dto/donation-query.dto';

@Injectable()
export class DonationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(mosqueId: string, query: DonationQueryDto) {
    return this.prisma.donation.findMany({
      where: {
        mosqueId,
        ...(query.from || query.to
          ? {
              donatedAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { donatedAt: 'desc' },
      take: 200,
      select: {
        id: true,
        amount: true,
        currency: true,
        type: true,
        channel: true,
        paymentMethod: true,
        status: true,
        donorName: true,
        donorEmail: true,
        donorPhone: true,
        isAnonymous: true,
        note: true,
        transactionId: true,
        donatedAt: true,
        fund: { select: { id: true, name: true } },
        donorMembership: { select: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
  }

  async summary(mosqueId: string, query: DonationQueryDto) {
    const donatedAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
    const rows = await this.prisma.donation.groupBy({
      by: ['type', 'status'],
      where: {
        mosqueId,
        status: { in: [DonationStatus.MANUAL, DonationStatus.PAID] },
        ...(query.from || query.to ? { donatedAt } : {}),
        ...(query.type ? { type: query.type } : {}),
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const total = rows.reduce((sum, row) => sum + Number(row._sum.amount ?? 0), 0);
    return { total, groups: rows.map((row) => ({
      type: row.type,
      status: row.status,
      total: Number(row._sum.amount ?? 0),
      count: row._count._all,
    })) };
  }

  async createManual(
    mosqueId: string,
    actorUserId: string,
    actorMembershipId: string,
    input: CreateDonationDto,
  ) {
    const fundId = await this.validateFund(mosqueId, input.fundId);
    const donorMembershipId = await this.validateMembership(mosqueId, input.donorMembershipId);
    const donatedAt = new Date();
    return this.prisma.$transaction(async (tx) => {
      const donation = await tx.donation.create({
        data: {
          mosqueId,
          fundId,
          donorMembershipId,
          createdByMembershipId: actorMembershipId,
          amount: new Prisma.Decimal(input.amount),
          type: input.type,
          channel: DonationChannel.ADMIN_ENTRY,
          paymentMethod: PaymentMethod.CASH,
          status: DonationStatus.MANUAL,
          donorName: input.donorName?.trim(),
          donorEmail: input.donorEmail?.trim().toLowerCase(),
          donorPhone: input.donorPhone?.trim(),
          note: input.note?.trim(),
          donatedAt,
        },
        select: { id: true, amount: true, type: true, status: true, donatedAt: true },
      });
      await writeAudit(tx, {
        mosqueId,
        userId: actorUserId,
        membershipId: actorMembershipId,
        action: 'donation.created',
        entity: 'Donation',
        entityId: donation.id,
        details: { amount: input.amount, type: input.type, status: donation.status },
      });
      return donation;
    });
  }

  async createPendingOnline(
    mosqueId: string,
    input: CreateDonationDto,
    transactionId: string,
  ) {
    const fundId = await this.validateFund(mosqueId, input.fundId);
    return this.prisma.donation.create({
      data: {
        mosqueId,
        fundId,
        amount: new Prisma.Decimal(input.amount),
        type: input.type,
        channel: DonationChannel.PUBLIC_ONLINE,
        paymentMethod: PaymentMethod.SSLCOMMERZ,
        status: DonationStatus.PENDING,
        donorName: input.donorName?.trim(),
        donorEmail: input.donorEmail?.trim().toLowerCase(),
        donorPhone: input.donorPhone?.trim(),
        transactionId,
      },
      select: { id: true, transactionId: true, amount: true, status: true },
    });
  }

  async updateOnlineStatus(
    transactionId: string,
    status: DonationStatus,
    validationId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const donation = await tx.donation.findUnique({
        where: { transactionId },
        select: { id: true, mosqueId: true, status: true, amount: true },
      });
      if (!donation) throw new NotFoundException('Donation transaction not found.');
      if (donation.status === DonationStatus.PAID || donation.status === DonationStatus.REFUNDED) {
        if (donation.status !== status) {
          throw new BadRequestException('A completed donation cannot be changed by a late callback.');
        }
        return donation;
      }

      const updated = await tx.donation.update({
        where: { id: donation.id },
        data: { status, gatewayValidationId: validationId },
        select: { id: true, mosqueId: true, status: true, amount: true },
      });
      await writeAudit(tx, {
        mosqueId: donation.mosqueId,
        action: 'donation.payment.status_changed',
        entity: 'Donation',
        entityId: donation.id,
        details: { status, validationId },
      });
      return updated;
    });
  }

  private async validateFund(mosqueId: string, fundId?: string) {
    if (!fundId) return undefined;
    const fund = await this.prisma.donationFund.findFirst({
      where: { id: fundId, mosqueId, isActive: true },
      select: { id: true },
    });
    if (!fund) throw new BadRequestException('Donation fund is not available for this mosque.');
    return fund.id;
  }

  private async validateMembership(mosqueId: string, membershipId?: string) {
    if (!membershipId) return undefined;
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, mosqueId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!membership) throw new BadRequestException('Donor membership is not active in this mosque.');
    return membership.id;
  }
}
