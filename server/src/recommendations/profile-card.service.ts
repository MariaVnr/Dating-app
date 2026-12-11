import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  calculateAge,
  type DatingGoal,
  type ImportanceSettings,
  type ProfileDetails,
  type RecommendationCard,
} from '@dating/shared';
import { FileStorageService } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  activityScore,
  ageScore,
  contentScore,
  distanceScore,
  GOAL_COMPATIBILITY,
  haversineKm,
  jaccard,
  newBonus,
  reasonsFor,
  weightsFromImportance,
} from './scoring';

/** Текст 403, коли користувач без анкети просить стрічку, налаштування чи чужу анкету. */
export const NO_PROFILE = 'Спочатку створіть анкету';
/** Текст 404: анкети немає, користувач неактивний, адміністратор або без анкети. */
export const PROFILE_NOT_FOUND = 'Анкету не знайдено';
/** Текст 400 для власного id — свою анкету дивляться на /profile. */
export const OWN_PROFILE = 'Свою анкету переглядайте в розділі «Мій профіль»';

/** Глядач — той, хто дивиться картку: його дані для відстані, спільних інтересів і оцінки S. */
export interface Viewer {
  userId: string;
  age: number;
  latitude: number;
  longitude: number;
  goal: DatingGoal;
  interestIds: number[];
  ageMin: number;
  ageMax: number;
  maxDistanceKm: number;
  importance: ImportanceSettings;
}

/** Факти про анкету, з яких рахується S. */
export interface ScoredProfile {
  age: number;
  distanceKm: number;
  goal: DatingGoal;
  interestIds: number[];
  lastActiveAt: Date;
  /** Profile.createdAt — для бонусу нової анкети B. */
  createdAt: Date;
}

export function utcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Картка і час останньої активності (потрібен картці профілю для «нещодавно онлайн»). */
export interface BuiltCard {
  card: RecommendationCard;
  lastActiveAt: Date;
}

/**
 * Складання картки анкети. Спільне для стрічки (UC-05), картки профілю (UC-06) і отриманих лайків (UC-14).
 */
@Injectable()
export class ProfileCardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
  ) {}

  /** Дані глядача; немає анкети — 403. */
  async viewer(userId: string): Promise<Viewer> {
    const p = await this.prisma.profile.findUnique({
      where: { userId },
      select: {
        latitude: true,
        longitude: true,
        goal: true,
        ageMin: true,
        ageMax: true,
        maxDistanceKm: true,
        importanceInterests: true,
        importanceGoal: true,
        importanceDistance: true,
        interests: { select: { interestId: true } },
        user: { select: { birthDate: true } },
      },
    });
    if (!p) throw new ForbiddenException(NO_PROFILE);
    return {
      userId,
      age: calculateAge(p.user.birthDate),
      latitude: p.latitude,
      longitude: p.longitude,
      goal: p.goal,
      interestIds: p.interests.map((i) => i.interestId),
      ageMin: p.ageMin,
      ageMax: p.ageMax,
      maxDistanceKm: p.maxDistanceKm,
      importance: {
        interests: p.importanceInterests,
        goal: p.importanceGoal,
        distance: p.importanceDistance,
      },
    };
  }

  /** Контентна оцінка S (ПЗ 3.2) за поточними налаштуваннями глядача, без колаборативної частини. */
  matchScore(viewer: Viewer, c: ScoredProfile, now = new Date()): number {
    return contentScore(
      {
        interests: jaccard(viewer.interestIds, c.interestIds),
        goal: GOAL_COMPATIBILITY[viewer.goal][c.goal],
        distance: distanceScore(c.distanceKm, viewer.maxDistanceKm),
        age: ageScore(viewer.age, c.age, viewer.ageMin, viewer.ageMax),
        activity: activityScore(c.lastActiveAt, now),
        bonus: newBonus(c.createdAt, now),
      },
      weightsFromImportance(viewer.importance),
    );
  }

  /**
   * Картка анкети candidateId для глядача.
   * score — оцінка з черги (стрічка); не передано — рахуємо S (картка профілю).
   * null — немає активного звичайного користувача з анкетою.
   */
  async card(viewer: Viewer, candidateId: string, score?: number): Promise<BuiltCard | null> {
    const candidate = await this.prisma.user.findFirst({
      where: { id: candidateId, role: 'USER', status: 'ACTIVE' },
      select: {
        name: true,
        birthDate: true,
        gender: true,
        lastActiveAt: true,
        profile: {
          select: {
            city: true,
            latitude: true,
            longitude: true,
            goal: true,
            bio: true,
            createdAt: true,
            interests: { select: { interest: { select: { id: true, name: true } } } },
          },
        },
        photos: { orderBy: { position: 'asc' } }, // головне фото — position 0
      },
    });
    if (!candidate?.profile) return null;
    const profile = candidate.profile;
    const now = new Date();

    const mine = new Set(viewer.interestIds);
    const interests = profile.interests.map(({ interest }) => ({
      id: interest.id,
      name: interest.name,
      common: mine.has(interest.id),
    }));
    const distanceKm = haversineKm(
      { lat: viewer.latitude, lng: viewer.longitude },
      { lat: profile.latitude, lng: profile.longitude },
    );
    const age = calculateAge(candidate.birthDate);
    const s =
      score ??
      this.matchScore(
        viewer,
        {
          age,
          distanceKm,
          goal: profile.goal,
          interestIds: interests.map((i) => i.id),
          lastActiveAt: candidate.lastActiveAt,
          createdAt: profile.createdAt,
        },
        now,
      );

    const card: RecommendationCard = {
      userId: candidateId,
      name: candidate.name,
      age,
      city: profile.city,
      distanceKm: Math.round(distanceKm),
      goal: profile.goal,
      bio: profile.bio,
      interests,
      photos: candidate.photos.map((p) => ({ id: p.id, url: this.files.url(p.fileName) })),
      // Оцінка може трохи перевищити 1 через бонус B, тому обмежуємо 100 %
      matchPercent: Math.round(Math.min(s, 1) * 100),
      reasons: reasonsFor({
        commonInterests: interests.filter((i) => i.common).length,
        goal: GOAL_COMPATIBILITY[viewer.goal][profile.goal],
        distanceKm,
        active: activityScore(candidate.lastActiveAt, now) === 1,
        candidateGender: candidate.gender,
      }),
    };
    return { card, lastActiveAt: candidate.lastActiveAt };
  }

  async recordView(viewerId: string, targetId: string): Promise<void> {
    await this.prisma.profileView.createMany({
      data: [{ viewerId, targetId, day: utcDay(new Date()) }],
      skipDuplicates: true,
    });
  }

  /** UC-06: картка профілю іншого користувача з відомостями про наші оцінки й пару. */
  async details(viewerId: string, targetId: string): Promise<ProfileDetails> {
    if (viewerId === targetId) throw new BadRequestException(OWN_PROFILE);

    const viewer = await this.viewer(viewerId);
    const built = await this.card(viewer, targetId);
    if (!built) throw new NotFoundException(PROFILE_NOT_FOUND);
    await this.recordView(viewerId, targetId);

    // Пара зберігається один раз: менший id — userA
    const [userAId, userBId] = viewerId < targetId ? [viewerId, targetId] : [targetId, viewerId];
    const [mine, theirs, match] = await Promise.all([
      this.prisma.interaction.findUnique({
        where: { fromUserId_toUserId: { fromUserId: viewerId, toUserId: targetId } },
        select: { type: true },
      }),
      this.prisma.interaction.findUnique({
        where: { fromUserId_toUserId: { fromUserId: targetId, toUserId: viewerId } },
        select: { type: true },
      }),
      this.prisma.match.findUnique({
        where: { userAId_userBId: { userAId, userBId } },
        select: { id: true, deletedAt: true },
      }),
    ]);

    return {
      ...built.card,
      activeRecently: activityScore(built.lastActiveAt, new Date()) === 1,
      myRating: mine?.type ?? null,
      likedMe: theirs?.type === 'LIKE',
      // Видалений чат (UC-19) — пари для картки вже немає
      matchId: match && !match.deletedAt ? match.id : null,
    };
  }
}
