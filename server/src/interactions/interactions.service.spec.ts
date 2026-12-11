import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createInteractionSchema } from '@dating/shared';
import type { ChatGateway } from '../chat/chat.gateway';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import { NO_PROFILE, ProfileCardService } from '../recommendations/profile-card.service';
import { ALREADY_RATED, InteractionsService } from './interactions.service';

const prisma = {
  profile: { findUnique: jest.fn() },
  user: { findFirst: jest.fn(), findUniqueOrThrow: jest.fn() },
  interaction: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
  recommendationQueueItem: { deleteMany: jest.fn() },
  match: { createMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(),
};
const files = { url: (name: string) => `/uploads/${name}` };
const gateway = { emitToUser: jest.fn(), isOnline: jest.fn() };
const service = new InteractionsService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
  new ProfileCardService(
    prisma as unknown as PrismaService,
    files as unknown as FileStorageService,
  ),
  gateway as unknown as ChatGateway,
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
    birthDate: new Date('2000-01-01T00:00:00Z'),
    photos: [{ fileName: 'main.jpg' }],
  });
  prisma.user.findUniqueOrThrow.mockResolvedValue({
    id: ME,
    name: 'Олена',
    birthDate: new Date('2002-06-12T00:00:00Z'),
    photos: [],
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

  it("пара створена: 'match:new' обом, кожному — дані іншого", async () => {
    prisma.interaction.findUnique.mockResolvedValue({ type: 'LIKE' });
    prisma.match.createMany.mockResolvedValue({ count: 1 });
    prisma.match.findUniqueOrThrow.mockResolvedValue({ id: 'm1' });
    gateway.isOnline.mockImplementation((id: string) => id === TARGET);

    await service.rate(ME, { toUserId: TARGET, type: 'LIKE' });

    expect(gateway.emitToUser.mock.calls).toEqual([
      [
        ME,
        'match:new',
        {
          matchId: 'm1',
          partner: {
            userId: TARGET,
            name: 'Андрій',
            age: expect.any(Number),
            photoUrl: '/uploads/main.jpg',
            online: true,
          },
          byMe: true,
        },
      ],
      [
        TARGET,
        'match:new',
        {
          matchId: 'm1',
          partner: {
            userId: ME,
            name: 'Олена',
            age: expect.any(Number),
            photoUrl: null,
            online: false,
          },
          byMe: false,
        },
      ],
    ]);
    // Подія — лише після завершення транзакції
    expect(gateway.emitToUser.mock.invocationCallOrder[0]).toBeGreaterThan(
      prisma.$transaction.mock.invocationCallOrder[0],
    );
  });

  it("без пари (лайк без зустрічного, пропуск, гонка) — 'match:new' не надсилається", async () => {
    prisma.interaction.findUnique.mockResolvedValue(null);
    await service.rate(ME, { toUserId: TARGET, type: 'LIKE' });
    await service.rate(ME, { toUserId: TARGET, type: 'SKIP' });
    prisma.interaction.findUnique.mockResolvedValue({ type: 'LIKE' });
    prisma.match.createMany.mockResolvedValue({ count: 0 });
    await service.rate(ME, { toUserId: TARGET, type: 'LIKE' });

    expect(gateway.emitToUser).not.toHaveBeenCalled();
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

describe('InteractionsService.received (UC-14)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const birthDate = new Date('2000-01-01T00:00:00Z');

  const viewerProfile = {
    latitude: 50.45,
    longitude: 30.52,
    goal: 'SERIOUS_RELATIONSHIP',
    ageMin: 20,
    ageMax: 30,
    maxDistanceKm: 50,
    importanceInterests: 70,
    importanceGoal: 60,
    importanceDistance: 40,
    interests: [{ interestId: 1 }, { interestId: 2 }, { interestId: 3 }],
    user: { birthDate },
  };

  /** Лайк від id: daysAgo — коли поставлено; interestIds визначають оцінку (більше спільних — вища). */
  const like = (id: string, daysAgo: number, interestIds: number[], photo = true) => ({
    createdAt: new Date(Date.now() - daysAgo * DAY),
    fromUser: {
      id,
      name: `Ім'я ${id}`,
      birthDate,
      lastActiveAt: new Date(),
      profile: {
        city: 'Київ',
        latitude: 50.45,
        longitude: 30.52,
        goal: 'SERIOUS_RELATIONSHIP',
        createdAt: new Date('2020-01-01T00:00:00Z'),
        interests: interestIds.map((i) => ({ interest: { id: i, name: `Інтерес ${i}` } })),
      },
      photos: photo ? [{ fileName: `${id}.jpg` }] : [],
    },
  });

  beforeEach(() => {
    prisma.profile.findUnique.mockResolvedValue(viewerProfile);
  });

  it('за matchPercent спаданням, за однакового — новіші вище', async () => {
    prisma.interaction.findMany.mockResolvedValue([
      like('low', 0.5, [9]),
      like('highOld', 2, [1, 2, 3]),
      like('highNew', 1, [1, 2, 3]),
    ]);

    const { items } = await service.received(ME);

    expect(items.map((i) => i.userId)).toEqual(['highNew', 'highOld', 'low']);
    expect(items[0].matchPercent).toBe(100);
    expect(items[0].matchPercent).toBeGreaterThan(items[2].matchPercent);
  });

  it('у запиті: лише LIKE мені, від активних USER з анкетою, яких я ще не оцінив(-ла)', async () => {
    prisma.interaction.findMany.mockResolvedValue([]);
    await service.received(ME);

    expect(prisma.interaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          toUserId: ME,
          type: 'LIKE',
          fromUser: {
            role: 'USER',
            status: 'ACTIVE',
            profile: { isNot: null },
            interactionsReceived: { none: { fromUserId: ME } },
          },
        },
      }),
    );
  });

  it('isNew — лайк молодший за 3 доби; newCount рахує нові', async () => {
    prisma.interaction.findMany.mockResolvedValue([like('fresh', 1, [1]), like('old', 5, [1])]);

    const res = await service.received(ME);

    expect(res.items.map((i) => [i.userId, i.isNew])).toEqual([
      ['fresh', true],
      ['old', false],
    ]);
    expect(res).toMatchObject({ total: 2, newCount: 1 });
  });

  it('поля рядка: до 2 спільних інтересів, головне фото або null', async () => {
    prisma.interaction.findMany.mockResolvedValue([
      like('a', 1, [3, 1, 2, 9]),
      like('b', 1, [9], false),
    ]);

    const [a, b] = (await service.received(ME)).items;

    expect(a).toMatchObject({
      userId: 'a',
      age: 26,
      city: 'Київ',
      distanceKm: 0,
      photoUrl: '/uploads/a.jpg',
      commonInterests: ['Інтерес 3', 'Інтерес 1'],
    });
    expect(b).toMatchObject({ photoUrl: null, commonInterests: [] });
  });

  it('порожній список', async () => {
    prisma.interaction.findMany.mockResolvedValue([]);
    expect(await service.received(ME)).toEqual({ items: [], total: 0, newCount: 0 });
  });

  it('у мене немає анкети — 403', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.received(ME)).rejects.toThrow(new ForbiddenException(NO_PROFILE));
    expect(prisma.interaction.findMany).not.toHaveBeenCalled();
  });
});
