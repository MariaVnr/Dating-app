import { Controller } from '@nestjs/common';
import { InteractionsService } from './interactions.service';

/** /api/interactions — лайки, пропуски, отримані лайки, створення матчу (UC-07, UC-14; FR-12, FR-14, FR-15). */
@Controller('interactions')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}
}
