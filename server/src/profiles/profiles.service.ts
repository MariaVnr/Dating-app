import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}
}
