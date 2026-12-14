import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMosqueFeaturesDto, UpdatePlatformFeaturesDto } from './platform-settings.dto';

const DEFAULT_SUPPORT_IMAGE = '/support.jpg';

@Injectable()
export class PlatformSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getFeatures() {
    const settings = await this.prisma.platformSetting.findMany({
      where: { key: { in: ['onlinePaymentsEnabled', 'aiAssistantEnabled', 'supportImageUrl'] } },
      select: { key: true, value: true },
    });
    const values = new Map(settings.map(({ key, value }) => [key, value]));
    return {
      onlinePaymentsEnabled: values.get('onlinePaymentsEnabled') !== 'false',
      aiAssistantEnabled: values.get('aiAssistantEnabled') !== 'false',
      supportImageUrl: values.get('supportImageUrl') || DEFAULT_SUPPORT_IMAGE,
    };
  }

  async updateFeatures(input: UpdatePlatformFeaturesDto) {
    if (
      input.onlinePaymentsEnabled === undefined
      && input.aiAssistantEnabled === undefined
      && input.supportImageUrl === undefined
    ) {
      throw new BadRequestException('অন্তত একটি সেটিংস দিতে হবে।');
    }

    if (input.supportImageUrl !== undefined) validateImageUrl(input.supportImageUrl);

    const updates: Array<[string, string]> = [];
    if (input.onlinePaymentsEnabled !== undefined) {
      updates.push(['onlinePaymentsEnabled', String(input.onlinePaymentsEnabled)]);
    }
    if (input.aiAssistantEnabled !== undefined) {
      updates.push(['aiAssistantEnabled', String(input.aiAssistantEnabled)]);
    }
    if (input.supportImageUrl !== undefined) {
      updates.push(['supportImageUrl', input.supportImageUrl.trim()]);
    }

    await this.prisma.$transaction(
      updates.map(([key, value]) => this.prisma.platformSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })),
    );
    return this.getFeatures();
  }

  async updateMosqueFeatures(mosqueId: string, input: UpdateMosqueFeaturesDto) {
    if (input.onlinePaymentsEnabled === undefined && input.aiAssistantEnabled === undefined) {
      throw new BadRequestException('অন্তত একটি সেটিংস দিতে হবে।');
    }
    const mosque = await this.prisma.mosque.findUnique({ where: { id: mosqueId }, select: { id: true } });
    if (!mosque) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
    return this.prisma.mosque.update({
      where: { id: mosqueId },
      data: input,
      select: {
        id: true,
        onlinePaymentsEnabled: true,
        aiAssistantEnabled: true,
      },
    });
  }

  async publicFeatures() {
    const features = await this.getFeatures();
    return {
      aiAssistantEnabled: features.aiAssistantEnabled,
      onlinePaymentsEnabled: features.onlinePaymentsEnabled,
      supportImageUrl: features.supportImageUrl,
    };
  }
}

function validateImageUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return;
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'https:') return;
  } catch {
    // The value is rejected below with a consistent validation error.
  }
  throw new BadRequestException('সাপোর্ট ছবির জন্য HTTPS URL অথবা সাইটের ভেতরের image path দিন।');
}
