import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** стрічка рекомендацій і її параметри (UC-05, UC-17; FR-9…FR-11). Алгоритм — ПЗ 3.3.1. */
@Injectable()
export class RecommendationsService {
  constructor(private readonly prisma: PrismaService) {}
}
