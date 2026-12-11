import { Body, Controller, Post } from '@nestjs/common';
import { createComplaintSchema, type CreateComplaintDto } from '@dating/shared';
import { ForbiddenMessage, Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ComplaintsService } from './complaints.service';

/** /api/complaints — подання скарг (UC-08; FR-16, FR-17). */
@Controller('complaints')
@Roles('USER')
@ForbiddenMessage('Скаржитися можуть лише користувачі')
export class ComplaintsController {
  constructor(private readonly complaintsService: ComplaintsService) {}

  /** FR-17: POST /api/complaints -> 201 { id }. */
  @Post()
  create(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createComplaintSchema)) dto: CreateComplaintDto,
  ) {
    return this.complaintsService.create(user.sub, dto);
  }
}
