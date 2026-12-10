import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** розгляд скарг, список користувачів, блокування (UC-11, UC-12, UC-18; FR-18, FR-19, FR-25). */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}
}
