import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import {
  NO_PROFILE,
  OWN_PROFILE,
  PROFILE_NOT_FOUND,
  ProfileCardService,
  utcDay,
} from './profile-card.service';

const prisma = {
  profile: { findUnique: jest.fn() },
  user: { findFirst: jest.fn() },
  interaction: { findUnique: jest.fn() },
  match: { findUnique: jest.fn() },
  profileView: { createMany: jest.fn() },
};
const files = { url: (name: string) => `/uploads/${name}` };
const service = new ProfileCardService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
);

const birthDate = new Date('2000-01-01T00:00:00Z');
const longAgo = new Date('2020-01-01T00:00:00Z');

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

const targetUser = () => ({
  name: 'Андрій',
  birthDate,
  gender: 'MALE',
  lastActiveAt: new Date(),
  profile: {
    city: 'Київ',
    latitude: 50.45,
    longitude: 30.52,
    goal: 'SERIOUS_RELATIONSHIP',
    bio: 'Люблю каву',
    createdAt: longAgo,
    interests: [1, 2, 9, 10].map((id) => ({ interest: { id, name: `Інтерес ${id}` } })),
  },
  photos: [{ id: 'p1', fileName: 'p1.jpg' }],
});

function mockRatings(ratings: Record<string, 'LIKE' | 'SKIP'>) {
  prisma.interaction.findUnique.mockImplementation(
    ({ where }: { where: { fromUserId_toUserId: { fromUserId: string; toUserId: string } } }) => {
      const { fromUserId, toUserId } = where.fromUserId_toUserId;
      const type = ratings[`${fromUserId}>${toUserId}`];
      return Promise.resolve(type ? { type } : null);
    },
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  prisma.profile.findUnique.mockResolvedValue(viewerProfile);
  prisma.user.findFirst.mockResolvedValue(targetUser());
  prisma.match.findUnique.mockResolvedValue(null);
  mockRatings({});
});

describe('ProfileCardService.details (UC-06)', () => {
  it('успіх: картка з оцінкою S за налаштуваннями глядача', async () => {
    const details = await service.details('u1', 'u2');

    expect(details).toMatchObject({
      userId: 'u2',
      name: 'Андрій',
      age: 26,
      city: 'Київ',
      distanceKm: 0,
      bio: 'Люблю каву',
      matchPercent: 79,
      photos: [{ id: 'p1', url: '/uploads/p1.jpg' }],
      activeRecently: true,
      myRating: null,
      likedMe: false,
      matchId: null,
    });
    expect(details.interests.filter((i) => i.common).map((i) => i.id)).toEqual([1, 2]);
    expect(details.reasons[0]).toBe('2 спільні інтереси');
    // шукаємо лише активного звичайного користувача
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u2', role: 'USER', status: 'ACTIVE' } }),
    );
  });

  it('давно не заходив — activeRecently: false', async () => {
    prisma.user.findFirst.mockResolvedValue({ ...targetUser(), lastActiveAt: longAgo });
    expect((await service.details('u1', 'u2')).activeRecently).toBe(false);
  });

  it('я лайкнула, він лайкнув мене, є пара — myRating, likedMe, matchId', async () => {
    mockRatings({ 'u1>u2': 'LIKE', 'u2>u1': 'LIKE' });
    prisma.match.findUnique.mockResolvedValue({ id: 'm1', deletedAt: null });

    const details = await service.details('u1', 'u2');

    expect(details).toMatchObject({ myRating: 'LIKE', likedMe: true, matchId: 'm1' });
    // пару шукаємо з меншим id як userA
    expect(prisma.match.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userAId_userBId: { userAId: 'u1', userBId: 'u2' } } }),
    );
  });

  it('я пропустила, він пропустив мене — likedMe: false', async () => {
    mockRatings({ 'u1>u2': 'SKIP', 'u2>u1': 'SKIP' });
    expect(await service.details('u1', 'u2')).toMatchObject({ myRating: 'SKIP', likedMe: false });
  });

  it('чат видалено — matchId: null', async () => {
    prisma.match.findUnique.mockResolvedValue({ id: 'm1', deletedAt: new Date() });
    expect((await service.details('u1', 'u2')).matchId).toBeNull();
  });

  it('власний id — 400, у БД не звертається', async () => {
    await expect(service.details('u1', 'u1')).rejects.toThrow(new BadRequestException(OWN_PROFILE));
    expect(prisma.profile.findUnique).not.toHaveBeenCalled();
  });

  it('немає активного користувача (зник, заблокований, адмін) — 404', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.details('u1', 'u2')).rejects.toThrow(
      new NotFoundException(PROFILE_NOT_FOUND),
    );
  });

  it('користувач без анкети — 404', async () => {
    prisma.user.findFirst.mockResolvedValue({ ...targetUser(), profile: null });
    await expect(service.details('u1', 'u2')).rejects.toThrow(
      new NotFoundException(PROFILE_NOT_FOUND),
    );
  });

  it('у глядача немає анкети — 403', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.details('u1', 'u2')).rejects.toThrow(new ForbiddenException(NO_PROFILE));
  });

  it('успіх — перегляд записується один на добу (skipDuplicates)', async () => {
    await service.details('u1', 'u2');

    expect(prisma.profileView.createMany).toHaveBeenCalledWith({
      data: [{ viewerId: 'u1', targetId: 'u2', day: utcDay(new Date()) }],
      skipDuplicates: true,
    });
  });

  it('картку не повернуто (400, 403, 404) — перегляд не записується', async () => {
    await expect(service.details('u1', 'u1')).rejects.toThrow(BadRequestException);
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.details('u1', 'u2')).rejects.toThrow(NotFoundException);
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.details('u1', 'u2')).rejects.toThrow(ForbiddenException);

    expect(prisma.profileView.createMany).not.toHaveBeenCalled();
  });
});

describe('ProfileCardService.card', () => {
  it('передана оцінка з черги має перевагу над S', async () => {
    const viewer = await service.viewer('u1');
    const built = await service.card(viewer, 'u2', 0.42);
    expect(built?.card.matchPercent).toBe(42);
  });
});

describe('utcDay', () => {
  it('обрізає час до початку доби за UTC', () => {
    expect(utcDay(new Date('2026-12-11T23:59:59+02:00')).toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
    expect(utcDay(new Date('2026-12-12T00:30:00+02:00')).toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
  });
});
