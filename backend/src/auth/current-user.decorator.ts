import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AccessTokenClaims, AuthenticatedMembership } from './auth.types';

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AccessTokenClaims => {
    const request = context.switchToHttp().getRequest<{ user: AccessTokenClaims }>();
    return request.user;
  },
);

export const CurrentMembership = createParamDecorator(
  (_: unknown, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<{ membership?: AuthenticatedMembership }>();
    return request.membership;
  },
);
