import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { InteractionsController } from './interactions.controller';
import { InteractionsService } from './interactions.service';

@Module({
  imports: [RecommendationsModule, ChatModule], // ChatGateway: подія 'match:new'
  controllers: [InteractionsController],
  providers: [InteractionsService],
  exports: [InteractionsService],
})
export class InteractionsModule {}
