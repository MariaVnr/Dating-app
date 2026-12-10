import { Controller } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { AdminService } from './admin.service';

/** /api/admin — розгляд скарг, список користувачів, блокування (UC-11, UC-12, UC-18; FR-18, FR-19, FR-25). */
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}
}
