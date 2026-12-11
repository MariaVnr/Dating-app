import {
  ExecutionContext,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import { ERROR_CODES } from '@dating/shared';
import type { PrismaService } from '../../prisma/prisma.service';
import type { JwtPayload } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

/** Імітація ExecutionContext: guard бере з нього лише handler, class і HTTP-запит. */
function contextWith(authorization?: string) {
  const request: { headers: { authorization?: string }; user?: JwtPayload } = {
    headers: { authorization },
  };
  const context = {
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

async function catchError(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('Очікувалась помилка');
}

describe('JwtAuthGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const jwt = { verifyAsync: jest.fn() };
  const prisma = {
    user: { findUnique: jest.fn(), updateMany: jest.fn() },
    complaint: { count: jest.fn() },
  };
  let guard: JwtAuthGuard;

  const payload: JwtPayload = { sub: 'u1', role: 'USER', ver: 2 };
  const dbUser = {
    id: 'u1',
    role: 'USER',
    status: 'ACTIVE',
    tokenVersion: 2,
    blockedUntil: null as Date | null,
    blockReason: null as string | null,
    blockComment: null as string | null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    reflector.getAllAndOverride.mockReturnValue(false); // за замовчуванням маршрут закритий
    guard = new JwtAuthGuard(
      jwt as unknown as JwtService,
      reflector as unknown as Reflector,
      prisma as unknown as PrismaService,
    );
  });

  it('відкритий маршрут (@Public) пропускає без токена і без звернення до БД', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    await expect(guard.canActivate(contextWith().context)).resolves.toBe(true);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('подія Socket.IO (ws): пропускає без JwtService і БД — сокет перевірено при підключенні', async () => {
    const wsContext = { getType: () => 'ws' } as unknown as ExecutionContext;

    await expect(guard.canActivate(wsContext)).resolves.toBe(true);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(reflector.getAllAndOverride).not.toHaveBeenCalled();
  });

  it('без токена: 401', async () => {
    const error = await catchError(guard.canActivate(contextWith().context));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('невалідний токен: 401', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('invalid signature'));

    const error = await catchError(guard.canActivate(contextWith('Bearer bad').context));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.message).toBe('Токен недійсний або прострочений');
  });

  it('видалений користувач: 401 «Користувача не знайдено»', async () => {
    jwt.verifyAsync.mockResolvedValue(payload);
    prisma.user.findUnique.mockResolvedValue(null);

    const error = await catchError(guard.canActivate(contextWith('Bearer t').context));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.message).toBe('Користувача не знайдено');
  });

  it('застаріла версія токена (після виходу): 401 SESSION_EXPIRED', async () => {
    jwt.verifyAsync.mockResolvedValue(payload); // ver: 2
    prisma.user.findUnique.mockResolvedValue({ ...dbUser, tokenVersion: 3 });

    const error = await catchError(guard.canActivate(contextWith('Bearer t').context));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({ code: ERROR_CODES.SESSION_EXPIRED });
  });

  it('блокування ще діє: 403 ACCOUNT_BLOCKED з причиною, строком і кількістю скарг', async () => {
    const until = new Date(Date.now() + 24 * 60 * 60 * 1000);
    jwt.verifyAsync.mockResolvedValue(payload);
    prisma.user.findUnique.mockResolvedValue({
      ...dbUser,
      status: 'BLOCKED',
      blockedUntil: until,
      blockReason: 'SPAM',
      blockComment: 'Реклама',
    });
    prisma.complaint.count.mockResolvedValue(4);

    const error = await catchError(guard.canActivate(contextWith('Bearer t').context));

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toEqual({
      message: 'Акаунт заблоковано адміністратором',
      code: ERROR_CODES.ACCOUNT_BLOCKED,
      blocked: {
        reason: 'SPAM',
        reasonLabel: 'Спам або реклама',
        comment: 'Реклама',
        until: until.toISOString(),
        complaints: 4,
      },
    });
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('безстрокове блокування: 403, until: null', async () => {
    jwt.verifyAsync.mockResolvedValue(payload);
    prisma.user.findUnique.mockResolvedValue({
      ...dbUser,
      status: 'BLOCKED',
      blockReason: 'OTHER',
    });

    const error = await catchError(guard.canActivate(contextWith('Bearer t').context));

    expect(error.getResponse()).toMatchObject({ blocked: { until: null } });
  });

  it('строк блокування минув: розблоковує і пропускає', async () => {
    jwt.verifyAsync.mockResolvedValue(payload);
    prisma.user.findUnique.mockResolvedValue({
      ...dbUser,
      status: 'BLOCKED',
      blockedUntil: new Date(Date.now() - 1000),
      blockReason: 'SPAM',
    });
    const { context, request } = contextWith('Bearer t');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', status: 'BLOCKED', blockedUntil: { lte: expect.any(Date) } },
      data: expect.objectContaining({ status: 'ACTIVE', blockedUntil: null, blockReason: null }),
    });
    expect(request.user).toEqual({ sub: 'u1', role: 'USER', ver: 2 });
  });

  it('успіх: кладе в request.user роль з БД, а не з токена', async () => {
    jwt.verifyAsync.mockResolvedValue(payload); // у токені role: USER
    prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: 'ADMIN' });
    const { context, request } = contextWith('Bearer t');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwt.verifyAsync).toHaveBeenCalledWith('t');
    expect(request.user).toEqual({ sub: 'u1', role: 'ADMIN', ver: 2 });
  });
});
