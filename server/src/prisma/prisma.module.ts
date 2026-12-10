import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global — PrismaService доступний у всіх модулях без повторного імпорту
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
