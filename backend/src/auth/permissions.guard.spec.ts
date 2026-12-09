import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { REQUIRED_PERMISSIONS } from './require-permissions.decorator';

describe('PermissionsGuard', () => {
  function makeGuard(permissions: string[], required: string[]) {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(required),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ membership: { role: { permissions } } }),
      }),
    } as unknown as ExecutionContext;
    return { guard, context, reflector };
  }

  it('requires every declared permission', () => {
    const { guard, context, reflector } = makeGuard(['events:read'], ['events:read', 'events:update']);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(REQUIRED_PERMISSIONS, expect.any(Array));
  });

  it('allows a mosque role with the explicit wildcard permission', () => {
    const { guard, context } = makeGuard(['*'], ['members:read', 'members:create']);

    expect(guard.canActivate(context)).toBe(true);
  });
});
