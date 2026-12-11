import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { ProfileStatsService } from './profile-stats.service';
import { PROFILE_NOT_CREATED } from './profiles.service';

const prisma = {
  user: { findUnique: jest.fn() },
  profileView: { count: jest.fn() },
  interaction: { count: jest.fn() },
  match: { count: jest.fn() },
};
const service = new ProfileStatsService(prisma as unknown as PrismaService);

const now = new Date('2026-12-11T15:00:00Z');
const weekAgo = new Date('2026-12-04T15:00:00Z');
const twoWeeksAgo = new Date('2026-11-27T15:00:00Z');

const whereOf = (mock: jest.Mock, n: number) => (mock.mock.calls[n][0] as { where: unknown }).where;

beforeEach(() => {
  jest.resetAllMocks();
  prisma.user.findUnique.mockResolvedValue({
    _count: { photos: 2 },
    profile: { bio: '  Люблю каву  ', _count: { interests: 5 } },
  });
  // Порядок викликів у Promise.all: спершу поточний тиждень, потім попередній
  prisma.profileView.count.mockResolvedValueOnce(12).mockResolvedValueOnce(9);
  prisma.interaction.count.mockResolvedValueOnce(4).mockResolvedValueOnce(5);
  prisma.match.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
});

describe('ProfileStatsService.stats', () => {
  it('поточний і попередній тиждень для переглядів, лайків і метчів', async () => {
    const stats = await service.stats('u1', now);

    expect(stats.week).toEqual({
      views: { current: 12, previous: 9 },
      likes: { current: 4, previous: 5 },
      matches: { current: 2, previous: 0 },
    });
  });

  it('перегляди — по календарних добах: 7 діб включно з сьогодні і 7 перед ними', async () => {
    await service.stats('u1', now);

    expect(whereOf(prisma.profileView.count, 0)).toEqual({
      targetId: 'u1',
      day: { gte: new Date('2026-12-05T00:00:00Z') },
    });
    expect(whereOf(prisma.profileView.count, 1)).toEqual({
      targetId: 'u1',
      day: { gte: new Date('2026-11-28T00:00:00Z'), lt: new Date('2026-12-05T00:00:00Z') },
    });
  });

  it('лайки — отримані LIKE за createdAt у вікнах [зараз-7д; зараз) і [зараз-14д; зараз-7д)', async () => {
    await service.stats('u1', now);

    expect(whereOf(prisma.interaction.count, 0)).toEqual({
      toUserId: 'u1',
      type: 'LIKE',
      createdAt: { gte: weekAgo, lt: now },
    });
    expect(whereOf(prisma.interaction.count, 1)).toEqual({
      toUserId: 'u1',
      type: 'LIKE',
      createdAt: { gte: twoWeeksAgo, lt: weekAgo },
    });
  });

  it('метчі — я userA або userB, видалені пари не відкидаються', async () => {
    await service.stats('u1', now);

    expect(whereOf(prisma.match.count, 0)).toEqual({
      OR: [{ userAId: 'u1' }, { userBId: 'u1' }],
      createdAt: { gte: weekAgo, lt: now },
    });
    expect(whereOf(prisma.match.count, 1)).toEqual({
      OR: [{ userAId: 'u1' }, { userBId: 'u1' }],
      createdAt: { gte: twoWeeksAgo, lt: weekAgo },
    });
  });

  it('заповненість — з кількості фото, довжини bio після trim і кількості інтересів', async () => {
    const { completeness } = await service.stats('u1', now);

    expect(completeness).toEqual({ percent: 70, hint: 'Додайте ще 2 фото' });
  });

  it('анкети немає — 404, як у GET /profiles/me; лічильники не рахуються', async () => {
    prisma.user.findUnique.mockResolvedValue({ _count: { photos: 0 }, profile: null });

    await expect(service.stats('u1', now)).rejects.toThrow(
      new NotFoundException(PROFILE_NOT_CREATED),
    );
    expect(prisma.profileView.count).not.toHaveBeenCalled();
  });
});
