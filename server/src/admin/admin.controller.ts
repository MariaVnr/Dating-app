import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  adminComplaintsQuerySchema,
  adminUsersQuerySchema,
  blockUserSchema,
  type AdminComplaintsQuery,
  type AdminUsersQuery,
  type BlockUserDto,
} from '@dating/shared';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { uuidPipe } from '../common/pipes/uuid.pipe';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdminService } from './admin.service';

export const INVALID_ID = 'Некоректний ідентифікатор';

/** /api/admin — розгляд скарг, список користувачів, блокування (UC-11, UC-12, UC-18; FR-18, FR-19, FR-25). */
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /** UC-18: GET /api/admin/users?q=&status=&minComplaints=&page= -> Paged<AdminUserRow>. */
  @Get('users')
  listUsers(@Query(new ZodValidationPipe(adminUsersQuerySchema)) query: AdminUsersQuery) {
    return this.adminService.listUsers(query);
  }

  /** UC-18: GET /api/admin/users/:id -> AdminUserDetails; 404 — немає або це адміністратор. */
  @Get('users/:id')
  getUser(@Param('id', uuidPipe(INVALID_ID)) id: string) {
    return this.adminService.getUser(id);
  }

  /** UC-12: POST /api/admin/users/:id/block -> 200 AdminUserDetails; 409 — уже заблоковано. */
  @Post('users/:id/block')
  @HttpCode(HttpStatus.OK)
  blockUser(
    @CurrentUser() admin: JwtPayload,
    @Param('id', uuidPipe(INVALID_ID)) id: string,
    @Body(new ZodValidationPipe(blockUserSchema)) dto: BlockUserDto,
  ) {
    return this.adminService.blockUser(admin.sub, id, dto);
  }

  /** UC-12: POST /api/admin/users/:id/unblock -> 200 AdminUserDetails; 409 — не заблоковано. */
  @Post('users/:id/unblock')
  @HttpCode(HttpStatus.OK)
  unblockUser(@Param('id', uuidPipe(INVALID_ID)) id: string) {
    return this.adminService.unblockUser(id);
  }

  /** UC-11: GET /api/admin/complaints?status=&reason=&q=&page= -> Paged<AdminComplaintRow> + stats. */
  @Get('complaints')
  listComplaints(
    @Query(new ZodValidationPipe(adminComplaintsQuerySchema)) query: AdminComplaintsQuery,
  ) {
    return this.adminService.listComplaints(query);
  }

  /** UC-11: GET /api/admin/complaints/:id -> AdminComplaintDetails. */
  @Get('complaints/:id')
  getComplaint(@Param('id', uuidPipe(INVALID_ID)) id: string) {
    return this.adminService.getComplaint(id);
  }

  /** UC-11: POST /api/admin/complaints/:id/reject -> 200 { status: 'REJECTED' }; 409 — уже розглянуто. */
  @Post('complaints/:id/reject')
  @HttpCode(HttpStatus.OK) // дія над наявним ресурсом, нічого не створюється — тому 200, а не 201
  rejectComplaint(@Param('id', uuidPipe(INVALID_ID)) id: string) {
    return this.adminService.rejectComplaint(id);
  }

  /** GET /api/admin/stats/pending -> { pending } для бейджа в меню. */
  @Get('stats/pending')
  pendingCount() {
    return this.adminService.pendingCount();
  }
}
