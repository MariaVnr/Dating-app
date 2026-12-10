import { Controller } from '@nestjs/common';
import { RecommendationsService } from './recommendations.service';

/** /api/recommendations — стрічка рекомендацій і її параметри (UC-05, UC-17; FR-9…FR-11). Алгоритм — ПЗ 3.3.1. */
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendationsService: RecommendationsService) {}
}
