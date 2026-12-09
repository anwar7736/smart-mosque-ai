import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MosqueAccessGuard } from './mosque-access.guard';

describe('MosqueAccessGuard', () => {
  const membership = {
    id: 'membership-1',
    userId: 'user-1',
    mosqueId: 'mosque-1',
    roleId: 'role-1',
    status: 'ACTIVE' as const,
    mosque: { id: 'mosque-1', slug: 'central-mosque', name: 'Central Mosque', isSuspended: false },
    role: { key: 'MOSQUE_ADMIN', name: 'Mosque Admin', permissions: ['*'] },
  };

  function makeGuard() {
    const prisma = {
      membership: { findFirst: jest.fn() },
      mosque: { findUnique: jest.fn() },
    } as unknown as PrismaService;
    const guard = new MosqueAccessGuard(prisma);
    const request = {
      user: {
        sub: 'user-1',
        isPlatformAdmin: false,
        mosqueId: 'mosque-1',
        membershipId: 'membership-1',
      },
      params: { slug: 'central-mosque' },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as ExecutionContext;
    return { guard, prisma, request, context };
  }

  it('attaches the active membership for the requested mosque', async () => {
    const { guard, prisma, request, context } = makeGuard();
    jest.mocked(prisma.membership.findFirst).mockResolvedValue(membership as never);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: 'membership-1',
        userId: 'user-1',
        mosqueId: 'mosque-1',
        mosque: { slug: 'central-mosque', isSuspended: false },
      }),
    }));
    expect(request).toHaveProperty('membership', membership);
  });

  it('rejects a valid membership when the URL names a different mosque', async () => {
    const { guard, prisma, request, context } = makeGuard();
    request.params.slug = 'another-mosque';
    jest.mocked(prisma.membership.findFirst).mockResolvedValue(null);
    jest.mocked(prisma.mosque.findUnique).mockResolvedValue({ id: 'mosque-2' } as never);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
