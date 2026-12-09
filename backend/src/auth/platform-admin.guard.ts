import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AccessTokenClaims } from './auth.types';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: AccessTokenClaims }>();
    if (!request.user?.isPlatformAdmin) {
      throw new ForbiddenException('Platform administrator access is required.');
    }
    return true;
  }
}
