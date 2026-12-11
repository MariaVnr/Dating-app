import { Body, Controller, Get, Put } from '@nestjs/common';
import { recommendationSettingsSchema, type RecommendationSettings } from '@dating/shared';
import { ForbiddenMessage, Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RecommendationsService } from './recommendations.service';

/** Текст 403 для адміністратора: у нього немає анкети, отже й стрічки. */
export const ADMIN_NO_RECOMMENDATIONS = 'Рекомендації доступні лише користувачам';

/** /api/recommendations — стрічка рекомендацій і її параметри (UC-05, UC-17; FR-9…FR-11). Алгоритм — ПЗ 3.3.1. */
@Controller('recommendations')
@Roles('USER') // на рівні класу — діє на всі маршрути
@ForbiddenMessage(ADMIN_NO_RECOMMENDATIONS)
export class RecommendationsController {
  constructor(private readonly recommendationsService: RecommendationsService) {}

  /** UC-05: GET /api/recommendations/next -> { card, remaining }; card: null — анкет немає. */
  @Get('next')
  next(@CurrentUser() user: JwtPayload) {
    return this.recommendationsService.next(user.sub);
  }

  /** UC-17: GET /api/recommendations/settings -> RecommendationSettings. */
  @Get('settings')
  getSettings(@CurrentUser() user: JwtPayload) {
    return this.recommendationsService.getSettings(user.sub);
  }

  /** UC-17: PUT /api/recommendations/settings (усі поля) -> збережені налаштування. */
  @Put('settings')
  updateSettings(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(recommendationSettingsSchema)) dto: RecommendationSettings,
  ) {
    return this.recommendationsService.updateSettings(user.sub, dto);
  }
}
