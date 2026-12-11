import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { ERROR_CODES } from '@dating/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { BLOCK_SELECT, ensureNotBlocked } from './blocking';
import type { JwtPayload } from './decorators/current-user.decorator';

/**
 * Перевірка токена — спільна для REST (JwtAuthGuard) і Socket.IO (ChatGateway).
 * Підпис перевіряє JwtService, а стан акаунта — база даних: користувач існує,
 * токен не анульовано виходом, акаунт не заблоковано.
 * Повертає дані для request.user / socket.data; у разі проблеми кидає 401 або 403.
 */
export async function authenticateToken(
  jwt: JwtService,
  prisma: PrismaService,
  token: string,
): Promise<JwtPayload> {
  let payload: JwtPayload;
  try {
    payload = await jwt.verifyAsync<JwtPayload>(token);
  } catch {
    throw new UnauthorizedException('Токен недійсний або прострочений');
  }

  // Підпис правильний, але з моменту видачі токена акаунт міг змінитися — перевіряємо в БД
  const user = await prisma.user.findUnique({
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
  await ensureNotBlocked(prisma, user);

  // Роль беремо з БД, а не з токена: якщо адміністратор змінив роль, це діє одразу
  return { sub: user.id, role: user.role, ver: user.tokenVersion };
}
