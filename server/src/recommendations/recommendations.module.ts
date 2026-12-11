import { Module } from '@nestjs/common';
import { CandidateRepository } from './candidate.repository';
import { CollaborativeService } from './collaborative.service';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  controllers: [RecommendationsController],
  providers: [RecommendationsService, CandidateRepository, CollaborativeService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
