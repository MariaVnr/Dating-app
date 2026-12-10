import { Controller } from '@nestjs/common';
import { ProfilesService } from './profiles.service';

/** /api/profiles — анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}
}
