import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRED_PERMISSIONS } from './require-permissions.decorator';
import { AuthenticatedMembership } from './auth.types';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<{
      membership?: AuthenticatedMembership;
    }>();
    const permissions = request.membership?.role.permissions ?? [];
    if (permissions.includes('*') || required.every((permission) => permissions.includes(permission))) {
      return true;
    }
    throw new ForbiddenException('আপনার মসজিদের ভূমিকা এই কাজটি করার অনুমতি দেয় না।');
  }
}
