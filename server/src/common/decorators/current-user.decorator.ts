import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Role } from '@prisma/client';

/** Вміст JWT-токена, який JwtAuthGuard кладе в request.user. */
export interface JwtPayload {
  sub: string; // id користувача
  role: Role;
  ver: number; // tokenVersion на момент видачі; guard порівнює з БД (вихід — UC-13)
}

/** Використання в контролері: handler(@CurrentUser() user: JwtPayload) */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload =>
    ctx.switchToHttp().getRequest<{ user: JwtPayload }>().user,
);
