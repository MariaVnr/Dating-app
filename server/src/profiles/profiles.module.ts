import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { Env } from '../config/env';
import { ChatModule } from '../chat/chat.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { InterestsController } from './interests.controller';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';
import { ProfileStatsService } from './profile-stats.service';

@Module({
  imports: [
    ChatModule, // ChatGateway: 'chat:deleted' партнерам після видалення акаунта
    RecommendationsModule, // ProfileCardService для картки профілю (UC-06)
    // Налаштування FileInterceptor для цього модуля. Через registerAsync, бо ліміт береться
    // з .env (MAX_PHOTO_MB), а в декораторі @UseInterceptors(FileInterceptor(...)) ConfigService недоступний.
    // Файл тримається в пам'яті (buffer) — на диск його пише FileStorageService після перевірок.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        limits: { fileSize: config.get('MAX_PHOTO_MB') * 1024 * 1024 },
      }),
    }),
  ],
  controllers: [ProfilesController, InterestsController],
  providers: [ProfilesService, ProfileStatsService],
  exports: [ProfilesService],
})
export class ProfilesModule {}
