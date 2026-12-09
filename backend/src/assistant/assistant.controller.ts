import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { AssistantService } from './assistant.service';
import { AssistantMessageDto } from './dto/assistant.dto';
import type { AccessTokenClaims, AuthenticatedMembership } from '../auth/auth.types';
import { CurrentMembership, CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MosqueAccessGuard } from '../auth/mosque-access.guard';

@Controller('public/assistant')
export class PublicAssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post()
  ask(@Body() input: AssistantMessageDto) {
    return this.assistant.askPublic(input);
  }
}

@Controller('mosques/:slug/assistant')
@UseGuards(JwtAuthGuard, MosqueAccessGuard)
export class TenantAssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('message')
  ask(
    @Body() input: AssistantMessageDto,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.assistant.askTenant(membership.mosqueId, user.sub, membership, input);
  }

  @Post('drafts/:id/confirm')
  confirm(
    @Param('id') id: string,
    @CurrentMembership() membership: AuthenticatedMembership,
    @CurrentUser() user: AccessTokenClaims,
  ) {
    return this.assistant.confirmDraft(membership.mosqueId, user.sub, membership, id);
  }
}
