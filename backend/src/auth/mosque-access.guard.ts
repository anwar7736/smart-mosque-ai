import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenClaims, AuthenticatedMembership } from './auth.types';

@Injectable()
export class MosqueAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      user?: AccessTokenClaims;
      params: Record<string, string>;
      membership?: AuthenticatedMembership;
    }>();
    const user = request.user;
    const slug = request.params.slug;

    if (!user || user.isPlatformAdmin || !user.sub || !user.membershipId || !slug) {
      throw new ForbiddenException('সক্রিয় মসজিদ সদস্যপদ প্রয়োজন।');
    }

    const membership = await this.prisma.membership.findFirst({
      where: {
        id: user.membershipId,
        userId: user.sub,
        mosqueId: user.mosqueId,
        status: 'ACTIVE',
        mosque: { slug, isSuspended: false },
      },
      select: {
        id: true,
        userId: true,
        mosqueId: true,
        roleId: true,
        status: true,
        mosque: { select: { id: true, slug: true, name: true, isSuspended: true } },
        role: { select: { key: true, name: true, permissions: true } },
      },
    });

    if (!membership) {
      const mosqueExists = await this.prisma.mosque.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!mosqueExists) throw new NotFoundException('মসজিদ পাওয়া যায়নি।');
      throw new ForbiddenException('আপনার বর্তমান লগইন এই মসজিদের জন্য অনুমোদিত নয়।');
    }

    request.membership = membership;
    return true;
  }
}
