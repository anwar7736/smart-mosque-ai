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
      throw new ForbiddenException('An active mosque membership is required.');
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
      if (!mosqueExists) throw new NotFoundException('Mosque not found.');
      throw new ForbiddenException('Your current login is not authorized for this mosque.');
    }

    request.membership = membership;
    return true;
  }
}
