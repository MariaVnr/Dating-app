import { ForbiddenException } from '@nestjs/common';
import { calculateAge } from '@dating/shared';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { Candidate, CandidateRepository } from './candidate.repository';
import type { CollaborativeService } from './collaborative.service';
import { ProfileCardService } from './profile-card.service';
import { NO_PROFILE, RecommendationsService } from './recommendations.service';

const prisma = {
  user: { findUnique: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn() },
  profile: { findUnique: jest.fn(), update: jest.fn() },
  interaction: { count: jest.fn() },
  recommendationQueueItem: {
    findFirst: jest.fn(),
    count: jest.fn(),
    deleteMany: jest.fn(),
    createMany: jest.fn(),
  },
  profileView: { createMany: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(), // lockUser
};
const candidates = { findCandidates: jest.fn() };
const collaborative = { isActive: jest.fn(), scores: jest.fn() };
const files = { url: (name: string) => `/uploads/${name}` };
const service = new RecommendationsService(
  prisma as unknown as PrismaService,
  candidates as unknown as CandidateRepository,
  collaborative as unknown as CollaborativeService,
  new ProfileCardService(
    prisma as unknown as PrismaService,
    files as unknown as FileStorageService,
  ),
);

const longAgo = new Date('2020-01-01T00:00:00Z'); // ні активності R, ні бонусу B

/** Користувачка: 26 років, Київ, радіус 50 км, вік 20–30, інтереси 1–3. */
const me = {
  gender: 'FEMALE',
  birthDate: new Date('2000-01-01T00:00:00Z'),
  profile: {
    preferredGender: 'MALE',
    ageMin: 20,
    ageMax: 30,
    maxDistanceKm: 50,
    importanceInterests: 70,
    importanceGoal: 60,
    importanceDistance: 40,
    latitude: 50.45,
    longitude: 30.52,
    goal: 'SERIOUS_RELATIONSHIP',
    interests: [{ interestId: 1 }, { interestId: 2 }, { interestId: 3 }],
  },
};

/** Кандидат-«близнюк»: ті самі вік, ціль і інтереси; відрізняється лише відстанню. */
const candidate = (i: number, distanceKm: number): Candidate => ({
  userId: `c${i}`,
  age: calculateAge(me.birthDate), // той самий вік, що в користувачки -> A = 1
  distanceKm,
  goal: 'SERIOUS_RELATIONSHIP',
  createdAt: longAgo,
  lastActiveAt: longAgo,
  interestIds: [1, 2, 3],
});

/** Рядки, передані в createMany. */
type QueueRow = { candidateId: string; position: number; score: number; explore: boolean };
const savedQueue = () =>
  (prisma.recommendationQueueItem.createMany.mock.calls[0][0] as { data: QueueRow[] }).data;

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
  prisma.user.findUnique.mockResolvedValue(me);
  prisma.interaction.count.mockResolvedValue(0);
  collaborative.isActive.mockReturnValue(false);
});

describe('RecommendationsService.buildQueue', () => {
  it('25 кандидатів: 16 найкращих за спаданням + 4 випадкові з решти', async () => {
    // c0 найближчий (найвища оцінка), c24 — найдальший
    candidates.findCandidates.mockResolvedValue(
      Array.from({ length: 25 }, (_, i) => candidate(i, i)),
    );

    expect(await service.buildQueue('u1')).toBe(20);

    expect(candidates.findCandidates).toHaveBeenCalledTimes(1); // кандидатів досить — без послаблення
    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    const rows = savedQueue();
    expect(rows.map((r) => r.position)).toEqual([...Array(20).keys()]);

    const top = rows.filter((r) => !r.explore);
    expect(top.map((r) => r.candidateId)).toEqual(Array.from({ length: 16 }, (_, i) => `c${i}`));
    const explore = rows.filter((r) => r.explore).map((r) => Number(r.candidateId.slice(1)));
    expect(explore).toHaveLength(4);
    expect(explore.every((i) => i >= 16)).toBe(true);
  });

  it('блокує рядок User перед пошуком кандидатів', async () => {
    candidates.findCandidates.mockResolvedValue([]);
    await service.buildQueue('u1');
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      candidates.findCandidates.mock.invocationCallOrder[0],
    );
  });

  it('менше 20 кандидатів — один раз послаблює фільтри; D рахується з новим радіусом', async () => {
    candidates.findCandidates
      .mockResolvedValueOnce([candidate(1, 50)])
      .mockResolvedValueOnce([candidate(1, 50), candidate(2, 60)]);

    expect(await service.buildQueue('u1')).toBe(2);

    expect(candidates.findCandidates).toHaveBeenCalledTimes(2);
    expect(candidates.findCandidates.mock.calls[0][1]).toEqual({
      radiusKm: 50,
      ageMin: 20,
      ageMax: 30,
    });
    expect(candidates.findCandidates.mock.calls[1][1]).toEqual({
      radiusKm: 100,
      ageMin: 18,
      ageMax: 32,
    });

    const [first, second] = savedQueue();
    expect(first.candidateId).toBe('c1');
    expect(first.score).toBeCloseTo(0.85);
    expect(second.candidateId).toBe('c2');
    expect([first.explore, second.explore]).toEqual([false, false]);
  });

  it('порожній результат — стара черга видалена, нова не записується', async () => {
    candidates.findCandidates.mockResolvedValue([]);

    expect(await service.buildQueue('u1')).toBe(0);
    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.recommendationQueueItem.createMany).not.toHaveBeenCalled();
  });

  it('CF увімкнено — записується H = α·S + (1 − α)·CF', async () => {
    candidates.findCandidates.mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => candidate(i, 0)),
    );
    prisma.interaction.count.mockResolvedValueOnce(30).mockResolvedValueOnce(5);
    collaborative.isActive.mockReturnValue(true);
    collaborative.scores.mockResolvedValue(new Map([['c0', 0.5]]));

    await service.buildQueue('u1');

    expect(collaborative.isActive).toHaveBeenCalledWith(30, 5);
    const c0 = savedQueue().find((r) => r.candidateId === 'c0')!;
    expect(c0.score).toBeCloseTo(0.8 * 0.95 + 0.2 * 0.5);
    const c1 = savedQueue().find((r) => r.candidateId === 'c1')!;
    expect(c1.score).toBeCloseTo(0.8 * 0.95);
  });

  it('без анкети — 403 «Спочатку створіть анкету»', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...me, profile: null });
    await expect(service.buildQueue('u1')).rejects.toThrow(new ForbiddenException(NO_PROFILE));
  });
});

describe('RecommendationsService.next', () => {
  const myProfile = {
    ...me.profile,
    interests: [{ interestId: 1 }],
    user: { birthDate: me.birthDate },
  };
  const candidateUser = {
    name: 'Андрій',
    birthDate: new Date('1998-06-01T00:00:00Z'),
    gender: 'MALE',
    lastActiveAt: new Date(),
    profile: {
      city: 'Київ',
      latitude: 50.45,
      longitude: 30.52,
      goal: 'SERIOUS_RELATIONSHIP',
      bio: '',
      createdAt: longAgo,
      interests: [{ interest: { id: 1, name: 'Кіно' } }, { interest: { id: 9, name: 'Біг' } }],
    },
    photos: [{ id: 'p1', fileName: 'p1.jpg' }],
  };

  beforeEach(() => {
    prisma.profile.findUnique.mockResolvedValue(myProfile);
  });

  it('повертає першу анкету черги, matchPercent обмежено 100 %', async () => {
    prisma.recommendationQueueItem.findFirst.mockResolvedValue({ candidateId: 'c1', score: 1.04 });
    prisma.user.findFirst.mockResolvedValue(candidateUser);
    prisma.recommendationQueueItem.count.mockResolvedValue(5);

    const { card, remaining } = await service.next('u1');

    expect(remaining).toBe(4);
    expect(card).toMatchObject({
      userId: 'c1',
      name: 'Андрій',
      distanceKm: 0,
      matchPercent: 100,
      photos: [{ id: 'p1', url: '/uploads/p1.jpg' }],
      interests: [
        { id: 1, name: 'Кіно', common: true },
        { id: 9, name: 'Біг', common: false },
      ],
    });
    expect(card!.reasons[0]).toBe('1 спільний інтерес');
    expect(candidates.findCandidates).not.toHaveBeenCalled();
  });

  it('оновлює lastActiveAt лише якщо минуло 5 хвилин (умова в WHERE)', async () => {
    prisma.recommendationQueueItem.findFirst.mockResolvedValue({ candidateId: 'c1', score: 0.5 });
    prisma.user.findFirst.mockResolvedValue(candidateUser);
    prisma.recommendationQueueItem.count.mockResolvedValue(1);

    const before = Date.now();
    await service.next('u1');

    const { where } = prisma.user.updateMany.mock.calls[0][0] as {
      where: { id: string; lastActiveAt: { lt: Date } };
    };
    expect(where.id).toBe('u1');
    expect(before - where.lastActiveAt.lt.getTime()).toBeGreaterThanOrEqual(5 * 60 * 1000 - 50);
  });

  it('кандидат зник або неактивний — рядок видаляється, береться наступний', async () => {
    prisma.recommendationQueueItem.findFirst
      .mockResolvedValueOnce({ candidateId: 'gone', score: 0.9 })
      .mockResolvedValueOnce({ candidateId: 'c1', score: 0.5 });
    prisma.user.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(candidateUser);
    prisma.recommendationQueueItem.count.mockResolvedValue(3);

    const { card } = await service.next('u1');

    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', candidateId: 'gone' },
    });
    expect(card?.userId).toBe('c1');
    // перегляд записано лише для показаної картки, не для зниклого кандидата
    expect(prisma.profileView.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.profileView.createMany).toHaveBeenCalledWith({
      data: [{ viewerId: 'u1', targetId: 'c1', day: expect.any(Date) }],
      skipDuplicates: true,
    });
  });

  it('черга порожня і кандидатів немає — будує один раз і повертає card: null', async () => {
    prisma.recommendationQueueItem.findFirst.mockResolvedValue(null);
    candidates.findCandidates.mockResolvedValue([]);

    expect(await service.next('u1')).toEqual({ card: null, remaining: 0 });
    expect(candidates.findCandidates).toHaveBeenCalledTimes(2);
    expect(prisma.profileView.createMany).not.toHaveBeenCalled(); // нічого не показано
  });
});

describe('RecommendationsService — налаштування', () => {
  const settings = {
    preferredGender: null,
    ageMin: 22,
    ageMax: 35,
    maxDistanceKm: 100,
    importance: { interests: 50, goal: 50, distance: 0 },
  };
  const row = {
    preferredGender: null,
    ageMin: 22,
    ageMax: 35,
    maxDistanceKm: 100,
    importanceInterests: 50,
    importanceGoal: 50,
    importanceDistance: 0,
  };

  it('GET без анкети — 403', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.getSettings('u1')).rejects.toThrow(new ForbiddenException(NO_PROFILE));
  });

  it('PUT зберігає налаштування, очищає чергу і повертає нові значення', async () => {
    prisma.profile.findUnique.mockResolvedValue({ userId: 'u1' });
    prisma.profile.update.mockResolvedValue(row);

    expect(await service.updateSettings('u1', settings)).toEqual(settings);

    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.profile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1' },
        data: expect.objectContaining({ maxDistanceKm: 100, importanceDistance: 0 }),
      }),
    );
  });
});
