import { Body, Controller, Get, Post } from '@nestjs/common';
import { createInteractionSchema, type CreateInteractionDto } from '@dating/shared';
import { ForbiddenMessage, Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { InteractionsService } from './interactions.service';

/** /api/interactions — лайки, пропуски, отримані лайки, створення матчу (UC-07, UC-14; FR-12, FR-14, FR-15). */
@Controller('interactions')
@Roles('USER')
@ForbiddenMessage('Оцінювати анкети можуть лише користувачі')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}

  /** UC-07: POST /api/interactions -> 201 InteractionResult; лайк у відповідь створює пару. */
  @Post()
  rate(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createInteractionSchema)) dto: CreateInteractionDto,
  ) {
    return this.interactionsService.rate(user.sub, dto);
  }

  /** UC-14: GET /api/interactions/received -> { items, total, newCount }. */
  @Get('received')
  received(@CurrentUser() user: JwtPayload) {
    return this.interactionsService.received(user.sub);
  }
}
