import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@prisma/client';
import { FORBIDDEN_MESSAGE_KEY, ROLES_KEY } from '../decorators/roles.decorator';
import type { JwtPayload } from '../decorators/current-user.decorator';

/** Пропускає запит, якщо маршрут без @Roles або роль користувача є в списку. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // getAllAndOverride: значення з методу важливіше за значення з класу контролера
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (!roles?.length) return true;

    const user = context.switchToHttp().getRequest<{ user?: JwtPayload }>().user;
    if (!user || !roles.includes(user.role)) {
      const message = this.reflector.getAllAndOverride<string | undefined>(
        FORBIDDEN_MESSAGE_KEY,
        targets,
      );
      throw new ForbiddenException(message ?? 'Недостатньо прав');
    }
    return true;
  }
}
