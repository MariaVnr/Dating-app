import { Body, Controller, Post } from '@nestjs/common';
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

  @Post()
  rate(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createInteractionSchema)) dto: CreateInteractionDto,
  ) {
    return this.interactionsService.rate(user.sub, dto);
  }
}
