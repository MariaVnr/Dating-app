import { Injectable, NotFoundException } from '@nestjs/common';
import { profileCompleteness, type ProfileStats } from '@dating/shared';
import { PrismaService } from '../prisma/prisma.service';
import { utcDay } from '../recommendations/profile-card.service';
import { PROFILE_NOT_CREATED } from './profiles.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;

function windows(now: Date) {
  const weekAgo = new Date(now.getTime() - WEEK_DAYS * DAY_MS);
  const twoWeeksAgo = new Date(now.getTime() - 2 * WEEK_DAYS * DAY_MS);
  // Перегляди зберігаються по добах: поточні — 7 календарних діб включно з сьогодні,
  // попередні — 7 діб перед ними
  const today = utcDay(now);
  const viewsFrom = new Date(today.getTime() - (WEEK_DAYS - 1) * DAY_MS);
  const viewsPrevFrom = new Date(viewsFrom.getTime() - WEEK_DAYS * DAY_MS);
  return { weekAgo, twoWeeksAgo, viewsFrom, viewsPrevFrom };
}

/** Статистика профілю і заповненість анкети. */
@Injectable()
export class ProfileStatsService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /api/profiles/me/stats; без анкети — 404, як і GET /profiles/me. */
  async stats(userId: string, now = new Date()): Promise<ProfileStats> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        _count: { select: { photos: true } },
        profile: { select: { bio: true, _count: { select: { interests: true } } } },
      },
    });
    if (!user?.profile) throw new NotFoundException(PROFILE_NOT_CREATED);

    const { weekAgo, twoWeeksAgo, viewsFrom, viewsPrevFrom } = windows(now);
    const current = { gte: weekAgo, lt: now };
    const previous = { gte: twoWeeksAgo, lt: weekAgo };
    const myMatches = { OR: [{ userAId: userId }, { userBId: userId }] };

    const [views, viewsPrev, likes, likesPrev, matches, matchesPrev] = await Promise.all([
      this.prisma.profileView.count({ where: { targetId: userId, day: { gte: viewsFrom } } }),
      this.prisma.profileView.count({
        where: { targetId: userId, day: { gte: viewsPrevFrom, lt: viewsFrom } },
      }),
      this.prisma.interaction.count({
        where: { toUserId: userId, type: 'LIKE', createdAt: current },
      }),
      this.prisma.interaction.count({
        where: { toUserId: userId, type: 'LIKE', createdAt: previous },
      }),
      this.prisma.match.count({ where: { ...myMatches, createdAt: current } }),
      this.prisma.match.count({ where: { ...myMatches, createdAt: previous } }),
    ]);

    return {
      completeness: profileCompleteness({
        photos: user._count.photos,
        bioLength: user.profile.bio.trim().length,
        interests: user.profile._count.interests,
      }),
      week: {
        views: { current: views, previous: viewsPrev },
        likes: { current: likes, previous: likesPrev },
        matches: { current: matches, previous: matchesPrev },
      },
    };
  }
}
