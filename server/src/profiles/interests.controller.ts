import { Controller, Get } from '@nestjs/common';
import { ProfilesService } from './profiles.service';

/**
 * /api/interests — словник інтересів для анкети
 */
@Controller('interests')
export class InterestsController {
  constructor(private readonly profilesService: ProfilesService) {}

  /** GET /api/interests -> 200 [{ id, name, category }] */
  @Get()
  findAll() {
    return this.profilesService.listInterests();
  }
}
