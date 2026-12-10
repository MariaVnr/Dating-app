import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { validateEnv } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { FilesModule } from './files/files.module';
import { ProfilesModule } from './profiles/profiles.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { InteractionsModule } from './interactions/interactions.module';
import { ChatModule } from './chat/chat.module';
import { ComplaintsModule } from './complaints/complaints.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    // Читає server/.env і перевіряє змінні Zod-схемою: сервер не стартує з помилкою в конфігурації
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    MailModule,
    FilesModule,
    AuthModule,
    ProfilesModule,
    RecommendationsModule,
    InteractionsModule,
    ChatModule,
    ComplaintsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Глобальні guards: спершу перевірка JWT, потім ролі. Відкриті маршрути позначаються @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
