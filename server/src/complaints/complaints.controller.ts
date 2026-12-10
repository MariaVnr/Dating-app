import { Controller } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';

/** /api/complaints — подання скарг (UC-08; FR-16, FR-17). */
@Controller('complaints')
export class ComplaintsController {
  constructor(private readonly complaintsService: ComplaintsService) {}
}
