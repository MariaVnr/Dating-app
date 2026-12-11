import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createInteractionSchema } from '@dating/shared';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ALREADY_RATED, InteractionsService } from './interactions.service';

const prisma = {
  profile: { findUnique: jest.fn() },
  user: { findFirst: jest.fn() },
  interaction: { create: jest.fn(), findUnique: jest.fn() },
  recommendationQueueItem: { deleteMany: jest.fn() },
  match: { createMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(),
};
const files = { url: (name: string) => `/uploads/${name}` };
const service = new InteractionsService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
);

// id як рядки: 'aaa' < 'bbb', тож у парі userA — завжди 'aaa'
const ME = 'bbb';
const TARGET = 'aaa';

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
  prisma.profile.findUnique.mockResolvedValue({ userId: ME });
  prisma.user.findFirst.mockResolvedValue({
    id: TARGET,
    name: 'Андрій',
    photos: [{ fileName: 'main.jpg' }],
  });
});

const lockedIds = () => prisma.$queryRaw.mock.calls.map((call: unknown[]) => call[1]);

describe('InteractionsService.rate', () => {
  it('пропуск: зберігає SKIP, прибирає анкету з черги, без перевірки взаємності', async () => {
    expect(await service.rate(ME, { toUserId: TARGET, type: 'SKIP' })).toEqual({ matched: false });

    expect(prisma.interaction.create).toHaveBeenCalledWith({
      data: { fromUserId: ME, toUserId: TARGET, type: 'SKIP' },
    });
    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: ME, candidateId: TARGET },
    });
    expect(prisma.interaction.findUnique).not.toHaveBeenCalled();
  });

  it('лайк без зустрічного — matched: false, пара не створюється', async () => {
    prisma.interaction.findUnique.mockResolvedValue(null);

    expect(await service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).toEqual({ matched: false });
    expect(prisma.match.createMany).not.toHaveBeenCalled();
  });

  it('зустрічний пропуск — теж не пара', async () => {
    prisma.interaction.findUnique.mockResolvedValue({ type: 'SKIP' });

    expect(await service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).toEqual({ matched: false });
    expect(prisma.match.createMany).not.toHaveBeenCalled();
  });

  it('взаємний лайк → пара (userA — менший id) і дані для вікна «Це взаємно!»', async () => {
    prisma.interaction.findUnique.mockResolvedValue({ type: 'LIKE' });
    prisma.match.createMany.mockResolvedValue({ count: 1 });
    prisma.match.findUniqueOrThrow.mockResolvedValue({ id: 'm1' });

    expect(await service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).toEqual({
      matched: true,
      matchId: 'm1',
      user: { id: TARGET, name: 'Андрій', photoUrl: '/uploads/main.jpg' },
    });
    expect(prisma.match.createMany).toHaveBeenCalledWith({
      data: [{ userAId: TARGET, userBId: ME }],
      skipDuplicates: true,
    });
  });

  it('гонка: пару вже створила інша транзакція — другої не буде, помилки теж', async () => {
    prisma.interaction.findUnique.mockResolvedValue({ type: 'LIKE' });
    // ON CONFLICT DO NOTHING: @@unique на Match не дав вставити дублікат
    prisma.match.createMany.mockResolvedValue({ count: 0 });

    expect(await service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).toEqual({ matched: false });
    expect(prisma.match.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('блокує обидва рядки User в однаковому порядку (за id) — до будь-яких змін', async () => {
    await service.rate(ME, { toUserId: TARGET, type: 'SKIP' });
    await service.rate(TARGET, { toUserId: ME, type: 'SKIP' });

    expect(lockedIds()).toEqual([TARGET, ME, TARGET, ME]);
    expect(prisma.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      prisma.interaction.create.mock.invocationCallOrder[0],
    );
  });

  it('повторна оцінка (P2002 на @@unique) — 409 «Ви вже оцінили цю анкету»', async () => {
    prisma.interaction.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );

    await expect(service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).rejects.toThrow(
      new ConflictException(ALREADY_RATED),
    );
  });

  it('сам собі — 400, у БД не звертається', async () => {
    await expect(service.rate(ME, { toUserId: ME, type: 'LIKE' })).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('немає активного користувача з анкетою — 404', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.interaction.create).not.toHaveBeenCalled();
  });

  it('у самого користувача немає анкети — 403', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.rate(ME, { toUserId: TARGET, type: 'LIKE' })).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('createInteractionSchema', () => {
  const id = '3f1c2a5e-8b7d-4c6a-9e0f-1a2b3c4d5e6f';

  it('приймає uuid і LIKE/SKIP', () => {
    expect(createInteractionSchema.safeParse({ toUserId: id, type: 'SKIP' }).success).toBe(true);
  });

  it.each([
    [{ toUserId: 'not-uuid', type: 'LIKE' }],
    [{ toUserId: id, type: 'SUPERLIKE' }],
    [{ toUserId: id }],
  ])('відхиляє %j', (body) => {
    expect(createInteractionSchema.safeParse(body).success).toBe(false);
  });
});
