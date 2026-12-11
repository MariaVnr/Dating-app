import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  calculateAge,
  type DatingGoal,
  type NextRecommendationResponse,
  type RecommendationCard,
  type RecommendationSettings,
} from '@dating/shared';
import { lockUser } from '../common/lock-user';
import { FileStorageService } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CandidateRepository,
  type Candidate,
  type Searcher,
  type SearchOptions,
} from './candidate.repository';
import { CollaborativeService } from './collaborative.service';
import { composeQueue, QUEUE_SIZE, relaxSearch } from './queue';
import {
  activityScore,
  ageScore,
  alpha,
  contentScore,
  distanceScore,
  GOAL_COMPATIBILITY,
  haversineKm,
  hybrid,
  jaccard,
  newBonus,
  reasonsFor,
  weightsFromImportance,
} from './scoring';

/** Текст 403, коли користувач без анкети просить стрічку або налаштування. */
export const NO_PROFILE = 'Спочатку створіть анкету';

/** lastActiveAt оновлюємо не частіше, ніж раз на 5 хвилин, — щоб не писати в БД на кожну картку. */
const ACTIVITY_UPDATE_MS = 5 * 60 * 1000;

/** Поля Profile, з яких складаються налаштування рекомендацій. */
const SETTINGS_SELECT = {
  preferredGender: true,
  ageMin: true,
  ageMax: true,
  maxDistanceKm: true,
  importanceInterests: true,
  importanceGoal: true,
  importanceDistance: true,
} satisfies Prisma.ProfileSelect;

type SettingsRow = Prisma.ProfileGetPayload<{ select: typeof SETTINGS_SELECT }>;

function toSettings(p: SettingsRow): RecommendationSettings {
  return {
    preferredGender: p.preferredGender,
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

/** Дані користувача, потрібні для оцінки кандидатів. */
interface ScoringContext {
  userId: string;
  age: number;
  goal: DatingGoal;
  interestIds: number[];
  importance: RecommendationSettings['importance'];
}

/** стрічка рекомендацій і її параметри */
@Injectable()
export class RecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly candidates: CandidateRepository,
    private readonly collaborative: CollaborativeService,
    private readonly files: FileStorageService,
  ) {}

  // ---------- Стрічка ----------

  /**
   * GET /next: перша анкета черги. Порожня черга — будуємо нову (один раз).
   * Анкета лишається в черзі, доки користувач її не оцінить (лайк/пропуск — модуль interactions).
   */
  async next(userId: string): Promise<NextRecommendationResponse> {
    await this.touchActivity(userId);

    let rebuilt = false;
    for (;;) {
      const item = await this.prisma.recommendationQueueItem.findFirst({
        where: { userId },
        orderBy: { position: 'asc' },
      });
      if (!item) {
        if (rebuilt) return { card: null, remaining: 0 }; // кандидатів немає навіть після побудови
        await this.buildQueue(userId);
        rebuilt = true;
        continue;
      }

      const card = await this.buildCard(userId, item.candidateId, item.score);
      if (card) {
        const total = await this.prisma.recommendationQueueItem.count({ where: { userId } });
        return { card, remaining: total - 1 };
      }
      // Поки анкета чекала в черзі, кандидата заблокували або він видалив профіль — прибираємо
      await this.prisma.recommendationQueueItem.deleteMany({
        where: { userId, candidateId: item.candidateId },
      });
    }
  }

  /**
   * Будує чергу заново; повертає кількість анкет у ній.
   *
   * Транзакція з блокуванням рядка User: два одночасні запити (наприклад, дві вкладки)
   * будують чергу по черзі, а не перемішують свої deleteMany/createMany.
   */
  buildQueue(userId: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          gender: true,
          birthDate: true,
          profile: {
            select: {
              ...SETTINGS_SELECT,
              latitude: true,
              longitude: true,
              goal: true,
              interests: { select: { interestId: true } },
            },
          },
        },
      });
      if (!user?.profile) throw new ForbiddenException(NO_PROFILE);
      const p = user.profile;

      const searcher: Searcher = {
        id: userId,
        gender: user.gender,
        age: calculateAge(user.birthDate),
        latitude: p.latitude,
        longitude: p.longitude,
        goal: p.goal,
        preferredGender: p.preferredGender,
      };

      // Етап 1: жорсткі фільтри; замало кандидатів — один раз послаблюємо
      let options: SearchOptions = {
        radiusKm: p.maxDistanceKm,
        ageMin: p.ageMin,
        ageMax: p.ageMax,
      };
      let candidates = await this.candidates.findCandidates(searcher, options, tx);
      if (candidates.length < QUEUE_SIZE) {
        options = relaxSearch(options);
        candidates = await this.candidates.findCandidates(searcher, options, tx);
      }

      // Етапи 2–3: оцінка S (і H, якщо ввімкнено CF), сортування за спаданням
      const context: ScoringContext = {
        userId,
        age: searcher.age,
        goal: p.goal,
        interestIds: p.interests.map((i) => i.interestId),
        importance: toSettings(p).importance,
      };
      const scored = await this.score(tx, context, candidates, options);
      scored.sort((a, b) => b.score - a.score);

      // Етап 4: 16 найкращих + 4 випадкові; стару чергу замінюємо новою
      const queue = composeQueue(scored);
      await tx.recommendationQueueItem.deleteMany({ where: { userId } });
      if (queue.length > 0) {
        await tx.recommendationQueueItem.createMany({
          data: queue.map(({ item, explore }, position) => ({
            userId,
            candidateId: item.userId,
            position,
            score: item.score,
            explore,
          })),
        });
      }
      return queue.length;
    });
  }

  /**
   * Оцінка кожного кандидата. D і A рахуються з тими межами, з якими шукали
   * (після послаблення — з послабленими), тому обидві лишаються в межах 0…1.
   */
  private async score(
    tx: Prisma.TransactionClient,
    me: ScoringContext,
    candidates: Candidate[],
    options: SearchOptions,
  ): Promise<{ userId: string; score: number }[]> {
    if (candidates.length === 0) return [];
    const now = new Date();
    const weights = weightsFromImportance(me.importance);

    // n — усі оцінки користувача, likes — з них лайки
    const n = await tx.interaction.count({ where: { fromUserId: me.userId } });
    const likes = await tx.interaction.count({ where: { fromUserId: me.userId, type: 'LIKE' } });
    const cf = this.collaborative.isActive(n, likes)
      ? await this.collaborative.scores(
          me.userId,
          candidates.map((c) => c.userId),
          tx,
        )
      : null;
    const a = alpha(n);

    return candidates.map((c) => {
      const s = contentScore(
        {
          interests: jaccard(me.interestIds, c.interestIds),
          goal: GOAL_COMPATIBILITY[me.goal][c.goal],
          distance: distanceScore(c.distanceKm, options.radiusKm),
          age: ageScore(me.age, c.age, options.ageMin, options.ageMax),
          activity: activityScore(c.lastActiveAt, now),
          bonus: newBonus(c.createdAt, now),
        },
        weights,
      );
      // H = α·S + (1 − α)·CF, поки CF вимкнено — просто S
      return { userId: c.userId, score: cf ? hybrid(s, cf.get(c.userId) ?? 0, a) : s };
    });
  }

  /** Картка кандидата; null — кандидат зник, заблокований або без анкети. */
  private async buildCard(
    userId: string,
    candidateId: string,
    score: number,
  ): Promise<RecommendationCard | null> {
    const me = await this.prisma.profile.findUnique({
      where: { userId },
      select: {
        latitude: true,
        longitude: true,
        goal: true,
        interests: { select: { interestId: true } },
      },
    });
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
            interests: { select: { interest: { select: { id: true, name: true } } } },
          },
        },
        photos: { orderBy: { position: 'asc' } }, // головне фото — position 0
      },
    });
    if (!me || !candidate?.profile) return null;
    const profile = candidate.profile;

    const mine = new Set(me.interests.map((i) => i.interestId));
    const interests = profile.interests.map(({ interest }) => ({
      id: interest.id,
      name: interest.name,
      common: mine.has(interest.id),
    }));
    const distanceKm = haversineKm(
      { lat: me.latitude, lng: me.longitude },
      { lat: profile.latitude, lng: profile.longitude },
    );

    return {
      userId: candidateId,
      name: candidate.name,
      age: calculateAge(candidate.birthDate),
      city: profile.city,
      distanceKm: Math.round(distanceKm),
      goal: profile.goal,
      bio: profile.bio,
      interests,
      photos: candidate.photos.map((p) => ({ id: p.id, url: this.files.url(p.fileName) })),
      // H може трохи перевищити 1 через бонус B, тому обмежуємо 100 %
      matchPercent: Math.round(Math.min(score, 1) * 100),
      reasons: reasonsFor({
        commonInterests: interests.filter((i) => i.common).length,
        goal: GOAL_COMPATIBILITY[me.goal][profile.goal],
        distanceKm,
        active: activityScore(candidate.lastActiveAt, new Date()) === 1,
        candidateGender: candidate.gender,
      }),
    };
  }

  /**
   * Оновлює lastActiveAt (для R інших користувачів), лише якщо минуло 5 хвилин.
   */
  private async touchActivity(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.user.updateMany({
      where: { id: userId, lastActiveAt: { lt: new Date(now.getTime() - ACTIVITY_UPDATE_MS) } },
      data: { lastActiveAt: now },
    });
  }

  // ---------- Налаштування ----------

  async getSettings(userId: string): Promise<RecommendationSettings> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: SETTINGS_SELECT,
    });
    if (!profile) throw new ForbiddenException(NO_PROFILE);
    return toSettings(profile);
  }

  /** Зберігає налаштування і очищає чергу — наступний /next побудує її за новими. */
  async updateSettings(
    userId: string,
    dto: RecommendationSettings,
  ): Promise<RecommendationSettings> {
    const profile = await this.prisma.$transaction(async (tx) => {
      // Блокування: паралельний buildQueue не запише чергу за старими налаштуваннями після очищення
      await lockUser(tx, userId);
      const existing = await tx.profile.findUnique({ where: { userId }, select: { userId: true } });
      if (!existing) throw new ForbiddenException(NO_PROFILE);

      await tx.recommendationQueueItem.deleteMany({ where: { userId } });
      return tx.profile.update({
        where: { userId },
        data: {
          preferredGender: dto.preferredGender,
          ageMin: dto.ageMin,
          ageMax: dto.ageMax,
          maxDistanceKm: dto.maxDistanceKm,
          importanceInterests: dto.importance.interests,
          importanceGoal: dto.importance.goal,
          importanceDistance: dto.importance.distance,
        },
        select: SETTINGS_SELECT,
      });
    });
    return toSettings(profile);
  }
}
