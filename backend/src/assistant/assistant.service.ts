import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AssistantDraftStatus,
  DonationChannel,
  DonationStatus,
  DonationType,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedMembership } from '../auth/auth.types';
import { DonationsService } from '../donations/donations.service';
import { writeAudit } from '../common/audit';
import { AssistantMessageDto } from './dto/assistant.dto';

type ToolCall = { name: string; args: Record<string, unknown> };
type GeminiPart = { text?: string; functionCall?: ToolCall };
type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
  error?: { message?: string };
};

const declarations = [
  {
    name: 'get_donation_summary',
    description: 'Read donation totals for a date range and optional donation type.',
    parameters: {
      type: 'OBJECT',
      properties: {
        from: { type: 'STRING', description: 'Start date, YYYY-MM-DD.' },
        to: { type: 'STRING', description: 'End date, YYYY-MM-DD.' },
        type: { type: 'STRING', enum: ['DAILY', 'WEEKLY', 'INDIVIDUAL'] },
      },
    },
  },
  {
    name: 'draft_donation',
    description: 'Prepare a manual donation entry. It will not be saved until the user confirms.',
    parameters: {
      type: 'OBJECT',
      required: ['amount', 'type'],
      properties: {
        amount: { type: 'NUMBER' },
        type: { type: 'STRING', enum: ['DAILY', 'WEEKLY', 'INDIVIDUAL'] },
        donorName: { type: 'STRING' },
        note: { type: 'STRING' },
      },
    },
  },
  {
    name: 'draft_expense',
    description: 'Prepare an expense entry. It will not be saved until the user confirms.',
    parameters: {
      type: 'OBJECT',
      required: ['category', 'description', 'amount', 'incurredAt'],
      properties: {
        category: { type: 'STRING' },
        description: { type: 'STRING' },
        amount: { type: 'NUMBER' },
        incurredAt: { type: 'STRING', description: 'ISO 8601 date.' },
      },
    },
  },
  {
    name: 'draft_event',
    description: 'Prepare a mosque event. It will not be saved until the user confirms.',
    parameters: {
      type: 'OBJECT',
      required: ['title', 'startsAt'],
      properties: {
        title: { type: 'STRING' },
        description: { type: 'STRING' },
        location: { type: 'STRING' },
        startsAt: { type: 'STRING', description: 'ISO 8601 date and time.' },
        endsAt: { type: 'STRING', description: 'ISO 8601 date and time.' },
      },
    },
  },
  {
    name: 'draft_prayer_schedule',
    description: 'Prepare a Jamaat time update. It will not be saved until the user confirms.',
    parameters: {
      type: 'OBJECT',
      required: ['date'],
      properties: {
        date: { type: 'STRING', description: 'Date in YYYY-MM-DD.' },
        fajrJamaat: { type: 'STRING' },
        dhuhrJamaat: { type: 'STRING' },
        asrJamaat: { type: 'STRING' },
        maghribJamaat: { type: 'STRING' },
        ishaJamaat: { type: 'STRING' },
        jummahJamaat: { type: 'STRING' },
        notes: { type: 'STRING' },
      },
    },
  },
];

const actionPermissions: Record<string, string> = {
  get_donation_summary: 'donations:reports',
  draft_donation: 'donations:create',
  draft_expense: 'expenses:create',
  draft_event: 'events:create',
  draft_prayer_schedule: 'prayer-schedule:update',
};

@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly donations: DonationsService,
    private readonly config: ConfigService,
  ) {}

  async askPublic(input: AssistantMessageDto) {
    const nearby = input.latitude !== undefined && input.longitude !== undefined
      ? await this.prisma.mosque.findMany({
          where: {
            isPublished: true,
            isSuspended: false,
            latitude: { not: null },
            longitude: { not: null },
          },
          select: {
            id: true,
            slug: true,
            name: true,
            address: true,
            city: true,
            latitude: true,
            longitude: true,
            prayerSchedules: {
              where: { date: { gte: todayDhaka() } },
              orderBy: { date: 'asc' },
              take: 1,
              select: {
                date: true,
                fajrJamaat: true,
                dhuhrJamaat: true,
                asrJamaat: true,
                maghribJamaat: true,
                ishaJamaat: true,
                jummahJamaat: true,
              },
            },
          },
          take: 500,
        })
      : await this.prisma.mosque.findMany({
          where: { isPublished: true, isSuspended: false },
          select: {
            id: true,
            slug: true,
            name: true,
            address: true,
            city: true,
            latitude: true,
            longitude: true,
            prayerSchedules: {
              where: { date: { gte: todayDhaka() } },
              orderBy: { date: 'asc' },
              take: 1,
              select: {
                date: true,
                fajrJamaat: true,
                dhuhrJamaat: true,
                asrJamaat: true,
                maghribJamaat: true,
                ishaJamaat: true,
                jummahJamaat: true,
              },
            },
          },
          take: 100,
        });

    const mosques = nearby
      .map((mosque) => ({
        ...mosque,
        distanceKm: input.latitude !== undefined && input.longitude !== undefined
          && mosque.latitude !== null && mosque.longitude !== null
          ? distanceKm(input.latitude, input.longitude, mosque.latitude, mosque.longitude)
          : null,
      }))
      .sort((left, right) => (left.distanceKm ?? Number.MAX_SAFE_INTEGER)
        - (right.distanceKm ?? Number.MAX_SAFE_INTEGER))
      .slice(0, 10)
      .map(({ id: _id, ...mosque }) => ({
        ...mosque,
        directionsUrl: mosque.latitude !== null && mosque.longitude !== null
          ? `https://www.google.com/maps/dir/?api=1&destination=${mosque.latitude},${mosque.longitude}`
          : null,
      }));

    const answer = await this.generateContent(
      input.message,
      `You are the public Smart MosqueAI assistant. Only answer from the supplied published mosque data. Never invent prayer/Jamaat times, addresses, distances, or donation/payment status. If a time is missing, explicitly say it is not published. Do not expose private or tenant-admin data. Recommend the nearest result when coordinates are supplied and include its supplied directions URL.`,
      [],
      { publishedMosques: mosques },
    );
    if (answer.toolCall) {
      throw new BadRequestException('The public assistant attempted an unsupported action.');
    }
    return { answer: answer.text, nearbyMosques: mosques };
  }

  async askTenant(
    mosqueId: string,
    userId: string,
    membership: AuthenticatedMembership,
    input: AssistantMessageDto,
  ) {
    const mosque = await this.prisma.mosque.findUniqueOrThrow({
      where: { id: mosqueId },
      select: { name: true, city: true, timeZone: true },
    });
    const answer = await this.generateContent(
      input.message,
      `You are the Smart MosqueAI assistant for ${mosque.name} in ${mosque.city}, timezone ${mosque.timeZone}. Use tools for mosque data or supported tasks; do not make up records. For a state change, create a draft and require explicit user confirmation before any persistence. The caller has these permissions: ${membership.role.permissions.join(', ') || 'none'}. Never claim a draft has been saved.`,
      declarations,
      null,
    );
    if (!answer.toolCall) return { answer: answer.text };

    const tool = answer.toolCall;
    const permission = actionPermissions[tool.name];
    if (!permission || !hasPermission(membership.role.permissions, permission)) {
      throw new ForbiddenException('Your mosque role does not allow this assistant action.');
    }
    if (tool.name === 'get_donation_summary') {
      const from = asOptionalDate(tool.args.from);
      const to = asOptionalDate(tool.args.to);
      const type = asOptionalDonationType(tool.args.type);
      return {
        answer: 'Here is the donation summary for this mosque.',
        data: await this.donations.summary(mosqueId, { from, to, type }),
      };
    }

    const draft = createActionDraft(tool);
    const saved = await this.prisma.assistantDraft.create({
      data: {
        mosqueId,
        userId,
        membershipId: membership.id,
        action: draft.action,
        summary: draft.summary,
        payload: draft.payload,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      select: { id: true, action: true, summary: true, payload: true, expiresAt: true },
    });
    return { answer: draft.summary, draft: saved };
  }

  async confirmDraft(
    mosqueId: string,
    userId: string,
    membership: AuthenticatedMembership,
    draftId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.assistantDraft.updateMany({
        where: {
          id: draftId,
          mosqueId,
          userId,
          membershipId: membership.id,
          status: AssistantDraftStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        data: { status: AssistantDraftStatus.CONFIRMED, confirmedAt: new Date() },
      });
      if (changed.count !== 1) {
        const draft = await tx.assistantDraft.findFirst({
          where: { id: draftId, mosqueId, userId, membershipId: membership.id },
          select: { status: true, expiresAt: true },
        });
        throw new ConflictException('This assistant draft is expired, already used, or belongs to another user.');
      }

      const draft = await tx.assistantDraft.findUniqueOrThrow({ where: { id: draftId } });
      const permission = actionPermissions[draft.action];
      if (!permission || !hasPermission(membership.role.permissions, permission)) {
        throw new ForbiddenException('Your current mosque role does not allow this action.');
      }
      const payload = asObject(draft.payload);
      const result = await this.applyDraft(tx, mosqueId, userId, membership.id, draft.action, payload);
      await writeAudit(tx, {
        mosqueId, userId, membershipId: membership.id,
        action: 'assistant.action.confirmed',
        entity: 'AssistantDraft',
        entityId: draftId,
        details: { action: draft.action, resultId: result.id },
      });
      return { confirmed: true, action: draft.action, result };
    });
  }

  private async applyDraft(
    tx: Prisma.TransactionClient,
    mosqueId: string,
    userId: string,
    membershipId: string,
    action: string,
    payload: Record<string, unknown>,
  ) {
    if (action === 'CREATE_DONATION') {
      const amount = positiveAmount(payload.amount);
      const type = requiredDonationType(payload.type);
      const record = await tx.donation.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          amount: new Prisma.Decimal(amount),
          type,
          channel: DonationChannel.ADMIN_ENTRY,
          paymentMethod: PaymentMethod.CASH,
          status: DonationStatus.MANUAL,
          donorName: optionalText(payload.donorName),
          note: optionalText(payload.note),
        },
        select: { id: true, amount: true, type: true, status: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'donation.created',
        entity: 'Donation', entityId: record.id,
      });
      return record;
    }
    if (action === 'CREATE_EXPENSE') {
      const record = await tx.expense.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          category: requiredText(payload.category),
          description: requiredText(payload.description),
          amount: new Prisma.Decimal(positiveAmount(payload.amount)),
          incurredAt: validDate(payload.incurredAt),
        },
        select: { id: true, amount: true, category: true, description: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'expense.created',
        entity: 'Expense', entityId: record.id,
      });
      return record;
    }
    if (action === 'CREATE_EVENT') {
      const startsAt = validDate(payload.startsAt);
      const endsAt = payload.endsAt === undefined ? undefined : validDate(payload.endsAt);
      if (endsAt && endsAt < startsAt) throw new BadRequestException('Event end time must follow its start time.');
      const record = await tx.event.create({
        data: {
          mosqueId,
          createdByMembershipId: membershipId,
          title: requiredText(payload.title),
          description: optionalText(payload.description),
          location: optionalText(payload.location),
          startsAt,
          endsAt,
        },
        select: { id: true, title: true, startsAt: true, endsAt: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'event.created',
        entity: 'Event', entityId: record.id,
      });
      return record;
    }
    if (action === 'UPDATE_PRAYER_SCHEDULE') {
      const date = requiredDateOnly(payload.date);
      const scheduleData = {
        updatedByMembershipId: membershipId,
        fajrJamaat: optionalText(payload.fajrJamaat),
        dhuhrJamaat: optionalText(payload.dhuhrJamaat),
        asrJamaat: optionalText(payload.asrJamaat),
        maghribJamaat: optionalText(payload.maghribJamaat),
        ishaJamaat: optionalText(payload.ishaJamaat),
        jummahJamaat: optionalText(payload.jummahJamaat),
        notes: optionalText(payload.notes),
      };
      const record = await tx.prayerSchedule.upsert({
        where: { mosqueId_date: { mosqueId, date } },
        create: { mosqueId, date, ...scheduleData },
        update: scheduleData,
        select: { id: true, date: true, fajrJamaat: true, dhuhrJamaat: true, asrJamaat: true, maghribJamaat: true, ishaJamaat: true, jummahJamaat: true },
      });
      await writeAudit(tx, {
        mosqueId, userId, membershipId, action: 'prayer-schedule.updated',
        entity: 'PrayerSchedule', entityId: record.id,
      });
      return record;
    }
    throw new BadRequestException('Unsupported assistant action.');
  }

  private async generateContent(
    message: string,
    instruction: string,
    tools: typeof declarations,
    context: unknown,
  ): Promise<{ text: string; toolCall?: ToolCall }> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey) throw new ServiceUnavailableException('The AI assistant is not configured.');
    const model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      systemInstruction: {
        parts: [{ text: `${instruction}${context ? `\nVerified data:\n${JSON.stringify(context)}` : ''}` }],
      },
      contents: [{ role: 'user', parts: [{ text: message }] }],
      ...(tools.length ? { tools: [{ functionDeclarations: tools }] } : {}),
      generationConfig: { temperature: 0.1, maxOutputTokens: 700 },
    };
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new ServiceUnavailableException(
        `The AI provider could not be reached: ${error instanceof Error ? error.message : 'network error'}`,
      );
    }
    const result = await response.json().catch(() => null) as GeminiResponse | null;
    if (!response.ok || !result) {
      throw new ServiceUnavailableException(result?.error?.message || 'The AI provider returned an invalid response.');
    }
    const parts = result.candidates?.[0]?.content?.parts;
    if (!parts) throw new ServiceUnavailableException('The AI provider returned no answer.');
    const toolCall = parts.find((part) => part.functionCall)?.functionCall;
    const text = parts.map((part) => part.text).filter((part): part is string => Boolean(part)).join('\n').trim();
    return { text: text || (toolCall ? 'I prepared a draft for your review.' : 'I could not produce an answer.'), toolCall };
  }
}

function hasPermission(permissions: string[], permission: string) {
  return permissions.includes('*') || permissions.includes(permission);
}

function createActionDraft(tool: ToolCall): {
  action: string;
  summary: string;
  payload: Prisma.InputJsonObject;
} {
  const args = tool.args;
  if (tool.name === 'draft_donation') {
    const amount = positiveAmount(args.amount);
    const type = requiredDonationType(args.type);
    return {
      action: 'CREATE_DONATION',
      summary: `Review donation: BDT ${amount.toFixed(2)}, ${type.toLowerCase()} contribution.`,
      payload: { amount, type, donorName: optionalText(args.donorName), note: optionalText(args.note) },
    };
  }
  if (tool.name === 'draft_expense') {
    const category = requiredText(args.category);
    const description = requiredText(args.description);
    const amount = positiveAmount(args.amount);
    const incurredAt = validDate(args.incurredAt).toISOString();
    return {
      action: 'CREATE_EXPENSE',
      summary: `Review expense: BDT ${amount.toFixed(2)} for ${description} (${category}) on ${incurredAt.slice(0, 10)}.`,
      payload: { category, description, amount, incurredAt },
    };
  }
  if (tool.name === 'draft_event') {
    const title = requiredText(args.title);
    const startsAt = validDate(args.startsAt).toISOString();
    const endsAt = args.endsAt === undefined ? undefined : validDate(args.endsAt).toISOString();
    if (endsAt && new Date(endsAt) < new Date(startsAt)) {
      throw new BadRequestException('Event end time must follow its start time.');
    }
    return {
      action: 'CREATE_EVENT',
      summary: `Review event "${title}" starting ${startsAt}.`,
      payload: {
        title,
        startsAt,
        endsAt,
        description: optionalText(args.description),
        location: optionalText(args.location),
      },
    };
  }
  if (tool.name === 'draft_prayer_schedule') {
    const date = requiredDateOnly(args.date).toISOString().slice(0, 10);
    const prayerKeys = ['fajrJamaat', 'dhuhrJamaat', 'asrJamaat', 'maghribJamaat', 'ishaJamaat', 'jummahJamaat'] as const;
    const updates = prayerKeys.reduce<Record<string, string>>((result, key) => {
      const value = optionalText(args[key]);
      if (value) result[key] = value;
      return result;
    }, {});
    if (!Object.keys(updates).length) throw new BadRequestException('At least one prayer time is required.');
    return {
      action: 'UPDATE_PRAYER_SCHEDULE',
      summary: `Review Jamaat schedule change for ${date}: ${Object.entries(updates).map(([key, value]) => `${key} ${value}`).join(', ')}.`,
      payload: { date, ...updates, notes: optionalText(args.notes) },
    };
  }
  throw new BadRequestException('The AI requested an unsupported action.');
}

function asObject(value: Prisma.JsonValue): Record<string, unknown> {
  if (!value || Array.isArray(value) || typeof value !== 'object') {
    throw new BadRequestException('Assistant action draft is malformed.');
  }
  return value as Record<string, unknown>;
}

function requiredText(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length < 2) {
    throw new BadRequestException('Assistant action is missing required text.');
  }
  return value.trim();
}

function optionalText(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return requiredText(value);
}

function positiveAmount(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount * 100)) {
    throw new BadRequestException('Assistant action amount must be a positive BDT value with at most two decimals.');
  }
  return amount;
}

function requiredDonationType(value: unknown): DonationType {
  if (value === 'DAILY' || value === 'WEEKLY' || value === 'INDIVIDUAL') return value;
  throw new BadRequestException('Assistant action donation type is invalid.');
}

function asOptionalDonationType(value: unknown) {
  if (value === undefined) return undefined;
  return requiredDonationType(value);
}

function asOptionalDate(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException('Assistant report dates must use YYYY-MM-DD.');
  }
  return value;
}

function validDate(value: unknown): Date {
  if (typeof value !== 'string') throw new BadRequestException('Assistant action date is missing.');
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new BadRequestException('Assistant action date is invalid.');
  return parsed;
}

function requiredDateOnly(value: unknown): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('Prayer schedule date must use YYYY-MM-DD.');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Prayer schedule date is invalid.');
  }
  return parsed;
}

function todayDhaka(): Date {
  const localDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${localDate}T00:00:00.000Z`);
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2))
    * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
