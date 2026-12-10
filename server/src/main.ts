import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import { AppModule } from './app.module';
import { Env } from './config/env';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Усі REST-маршрути починаються з /api (Vite проксіює їх на цей сервер)
  app.setGlobalPrefix('api');
  app.enableCors({ origin: config.get('CLIENT_URL'), credentials: true });
  // Фотографії профілів: /uploads/<ім'я файлу>
  app.useStaticAssets(resolve(config.get('UPLOAD_DIR')), { prefix: '/uploads' });
  app.enableShutdownHooks();

  const port = config.get('PORT');
  await app.listen(port);
  console.log(`API: http://localhost:${port}/api`);
}

void bootstrap();
