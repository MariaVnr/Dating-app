import { ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { ERROR_CODES } from '@dating/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { authenticateToken } from './authenticate-token';

const jwt = { verifyAsync: jest.fn() };
const prisma = {
  user: { findUnique: jest.fn(), updateMany: jest.fn() },
  complaint: { count: jest.fn() },
};
const check = (token = 't') =>
  authenticateToken(jwt as unknown as JwtService, prisma as unknown as PrismaService, token);

async function catchError(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('Очікувалась помилка');
}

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
  jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'USER', ver: 2 });
  prisma.user.findUnique.mockResolvedValue(dbUser);
});

describe('authenticateToken', () => {
  it('невірний підпис або прострочений токен: 401, у БД не йде', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('invalid signature'));

    const error = await catchError(check('bad'));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.message).toBe('Токен недійсний або прострочений');
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('старий tokenVersion (після виходу): 401 SESSION_EXPIRED', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...dbUser, tokenVersion: 3 });

    const error = await catchError(check());

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({ code: ERROR_CODES.SESSION_EXPIRED });
  });

  it('заблокований: 403 ACCOUNT_BLOCKED', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...dbUser,
      status: 'BLOCKED',
      blockReason: 'SPAM',
    });
    prisma.complaint.count.mockResolvedValue(1);

    const error = await catchError(check());

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: ERROR_CODES.ACCOUNT_BLOCKED });
  });

  it('видалений користувач: 401', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    expect(await catchError(check())).toBeInstanceOf(UnauthorizedException);
  });

  it('успіх: повертає id, роль з БД і версію токена', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: 'ADMIN' });

    await expect(check()).resolves.toEqual({ sub: 'u1', role: 'ADMIN', ver: 2 });
    expect(jwt.verifyAsync).toHaveBeenCalledWith('t');
  });
});
