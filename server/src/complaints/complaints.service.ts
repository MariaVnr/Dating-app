import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** подання скарг (UC-08; FR-16, FR-17). */
@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}
}
