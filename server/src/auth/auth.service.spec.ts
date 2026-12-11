import { ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { ERROR_CODES } from '@dating/shared';
import type { Env } from '../config/env';
import type { MailService } from '../mail/mail.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

/** Чекає, що проміс відхилено, і повертає помилку для подальших перевірок. */
async function catchError(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('Очікувалась помилка');
}

describe('AuthService.login', () => {
  const PASSWORD = 'secret123';
  let passwordHash: string;

  // Замість справжніх Prisma і JwtService — об'єкти з jest.fn(), поведінку задаємо в кожному тесті
  const prisma = {
    user: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    complaint: { count: jest.fn() },
  };
  const jwt = { signAsync: jest.fn() };
  let service: AuthService;

  beforeAll(async () => {
    passwordHash = await argon2.hash(PASSWORD); // справжній хеш Argon2 — рахуємо один раз
  });

  beforeEach(() => {
    jest.resetAllMocks();
    jwt.signAsync.mockResolvedValue('signed-token');
    service = new AuthService(
      prisma as unknown as PrismaService,
      {} as MailService, // login пошту не використовує
      {} as ConfigService<Env, true>,
      jwt as unknown as JwtService,
    );
  });

  const user = (status: 'PENDING' | 'ACTIVE' | 'BLOCKED') => ({
    id: 'u1',
    email: 'user@mail.com',
    passwordHash,
    role: 'USER',
    status,
    tokenVersion: 3,
    blockedUntil: null as Date | null,
    blockReason: null as string | null,
    blockComment: null as string | null,
  });

  it('успіх: оновлює lastActiveAt і повертає токен з ver = tokenVersion', async () => {
    prisma.user.findUnique.mockResolvedValue(user('ACTIVE'));

    const result = await service.login({ email: 'user@mail.com', password: PASSWORD });

    expect(result).toEqual({ accessToken: 'signed-token' });
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1', role: 'USER', ver: 3 });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { lastActiveAt: expect.any(Date) as Date },
    });
  });

  it('невідомий email: 401 INVALID_CREDENTIALS, пароль все одно перевіряється фіктивним хешем', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const error = await catchError(service.login({ email: 'no@mail.com', password: PASSWORD }));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({ code: ERROR_CODES.INVALID_CREDENTIALS });
    // Фіктивний хеш створено — отже, argon2.verify виконувався і для неіснуючого email
    expect((service as unknown as { dummyHash?: Promise<string> }).dummyHash).toBeDefined();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('неправильний пароль: те саме 401 INVALID_CREDENTIALS', async () => {
    prisma.user.findUnique.mockResolvedValue(user('ACTIVE'));

    const error = await catchError(service.login({ email: 'user@mail.com', password: 'wrong999' }));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({
      message: 'Невірний email або пароль',
      code: ERROR_CODES.INVALID_CREDENTIALS,
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('PENDING: 403 EMAIL_NOT_VERIFIED', async () => {
    prisma.user.findUnique.mockResolvedValue(user('PENDING'));

    const error = await catchError(service.login({ email: 'user@mail.com', password: PASSWORD }));

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: ERROR_CODES.EMAIL_NOT_VERIFIED });
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('BLOCKED, строк ще діє: 403 ACCOUNT_BLOCKED з описом блокування, токена немає', async () => {
    const until = new Date(Date.now() + 60 * 60 * 1000);
    prisma.user.findUnique.mockResolvedValue({
      ...user('BLOCKED'),
      blockedUntil: until,
      blockReason: 'OFFENSIVE_MESSAGES',
    });
    prisma.complaint.count.mockResolvedValue(2);

    const error = await catchError(service.login({ email: 'user@mail.com', password: PASSWORD }));

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({
      code: ERROR_CODES.ACCOUNT_BLOCKED,
      blocked: {
        reason: 'OFFENSIVE_MESSAGES',
        reasonLabel: 'Образлива поведінка',
        comment: null,
        until: until.toISOString(),
        complaints: 2,
      },
    });
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('BLOCKED, строк минув: блокування знімається, вхід успішний', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...user('BLOCKED'),
      blockedUntil: new Date(Date.now() - 1000),
      blockReason: 'SPAM',
    });

    expect(await service.login({ email: 'user@mail.com', password: PASSWORD })).toEqual({
      accessToken: 'signed-token',
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', status: 'BLOCKED', blockedUntil: { lte: expect.any(Date) } },
      data: expect.objectContaining({ status: 'ACTIVE' }),
    });
    // ver у токені — той самий tokenVersion: блокування його не змінює
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1', role: 'USER', ver: 3 });
  });
});
