import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** лайки, пропуски, отримані лайки, створення матчу (UC-07, UC-14; FR-12, FR-14, FR-15). */
@Injectable()
export class InteractionsService {
  constructor(private readonly prisma: PrismaService) {}
}
