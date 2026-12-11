import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@prisma/client';
import { AdminController } from '../../admin/admin.controller';
import { ADMIN_NO_PROFILE, ProfilesController } from '../../profiles/profiles.controller';
import { RolesGuard } from './roles.guard';

/**
 * Справжній Reflector читає метадані, які поставили декоратори @Roles / @ForbiddenMessage
 * на методах контролерів, — тобто перевіряємо і guard, і розмітку маршрутів.
 */
const guard = new RolesGuard(new Reflector());

/** Мінімальний ExecutionContext: який метод якого контролера викликається і хто користувач. */
function contextFor(
  controller: new (...args: never[]) => unknown,
  method: string,
  role: Role,
): ExecutionContext {
  const handler = (controller.prototype as Record<string, () => unknown>)[method];
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role, ver: 0 } }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it.each(['create', 'uploadPhoto'])(
    'ADMIN → POST профілю (%s): 403 «Адміністратор не створює анкету»',
    (method) => {
      const check = () => guard.canActivate(contextFor(ProfilesController, method, 'ADMIN'));
      expect(check).toThrow(ForbiddenException);
      expect(check).toThrow(ADMIN_NO_PROFILE);
    },
  );

  it.each(['create', 'uploadPhoto'])('USER → POST профілю (%s): пропускає', (method) => {
    expect(guard.canActivate(contextFor(ProfilesController, method, 'USER'))).toBe(true);
  });

  it('маршрут без @Roles пропускає будь-яку роль', () => {
    expect(guard.canActivate(contextFor(ProfilesController, 'getMine', 'ADMIN'))).toBe(true);
  });

  it('без @ForbiddenMessage — загальний текст «Недостатньо прав»', () => {
    // AdminController має @Roles('ADMIN') на класі; обробник — будь-яка функція без метаданих
    const context = {
      getHandler: () => function handler() {},
      getClass: () => AdminController,
      switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role: 'USER', ver: 0 } }) }),
    } as unknown as ExecutionContext;
    expect(() => guard.canActivate(context)).toThrow('Недостатньо прав');
  });
});
