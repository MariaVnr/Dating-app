import { Module } from '@nestjs/common';
import { CandidateRepository } from './candidate.repository';
import { CollaborativeService } from './collaborative.service';
import { ProfileCardService } from './profile-card.service';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  controllers: [RecommendationsController],
  providers: [
    RecommendationsService,
    CandidateRepository,
    CollaborativeService,
    ProfileCardService,
  ],
  exports: [RecommendationsService, ProfileCardService],
})
export class RecommendationsModule {}
