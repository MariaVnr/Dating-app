import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** список чатів, історія, видалення чату (UC-09, UC-10, UC-19; FR-20…FR-23). */
@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}
}
