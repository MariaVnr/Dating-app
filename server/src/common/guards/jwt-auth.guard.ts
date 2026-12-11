import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ERROR_CODES } from '@dating/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { BLOCK_SELECT, ensureNotBlocked } from '../blocking';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { JwtPayload } from '../decorators/current-user.decorator';

/**
 * Перевіряє заголовок «Authorization: Bearer <токен>» для кожного REST-запиту,
 * крім маршрутів з @Public(). Підпис токена перевіряє JwtService, а стан акаунта —
 * база даних: користувач існує, токен не анульовано виходом, акаунт не заблоковано.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) throw new UnauthorizedException('Потрібна авторизація');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Токен недійсний або прострочений');
    }

    // Підпис правильний, але з моменту видачі токена акаунт міг змінитися — перевіряємо в БД
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, tokenVersion: true, ...BLOCK_SELECT },
    });
    // Акаунт видалено (UC-16)
    if (!user) throw new UnauthorizedException('Користувача не знайдено');
    // Користувач вийшов (UC-13): tokenVersion збільшено, старі токени недійсні
    if (user.tokenVersion !== payload.ver) {
      throw new UnauthorizedException({
        message: 'Сесію завершено. Увійдіть знову',
        code: ERROR_CODES.SESSION_EXPIRED,
      });
    }
    // Заблоковано (UC-12): 403 з описом; строк минув — розблоковуємо і пускаємо
    await ensureNotBlocked(this.prisma, user);

    // Роль беремо з БД, а не з токена: якщо адміністратор змінив роль, це діє одразу
    request.user = { sub: user.id, role: user.role, ver: user.tokenVersion };
    return true;
  }
}
