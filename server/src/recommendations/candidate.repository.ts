import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DATING_GOALS, type DatingGoal, type Gender } from '@dating/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EARTH_RADIUS_KM, GOAL_COMPATIBILITY } from './scoring';

/** Користувач, для якого шукаємо кандидатів (дані з його User і Profile). */
export interface Searcher {
  id: string;
  gender: Gender;
  age: number;
  latitude: number;
  longitude: number;
  goal: DatingGoal;
  preferredGender: Gender | null;
}

/** Параметри пошуку: свої з анкети або послаблені. */
export interface SearchOptions {
  radiusKm: number;
  ageMin: number;
  ageMax: number;
}

/** Кандидат, що пройшов жорсткі фільтри, — усе потрібне для оцінки S. */
export interface Candidate {
  userId: string;
  age: number;
  distanceKm: number;
  goal: DatingGoal;
  /** Коли створено анкету — для бонусу B нової анкети. */
  createdAt: Date;
  lastActiveAt: Date;
  interestIds: number[];
}

/** Дата «сьогодні» за UTC у вигляді РРРР-ММ-ДД — так само, як рахує calculateAge. */
const todayUtc = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class CandidateRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCandidates(
    user: Searcher,
    { radiusKm, ageMin, ageMax }: SearchOptions,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Candidate[]> {
    // Цілі з G > 0 для цілі користувача — беремо з тієї ж матриці, що й оцінка (одне джерело правди)
    const goals = DATING_GOALS.filter((g) => GOAL_COMPATIBILITY[user.goal][g] > 0);
    const lat = user.latitude;
    const lng = user.longitude;

    return db.$queryRaw<Candidate[]>`
      SELECT c."userId", c.age, c."distanceKm", c.goal, c."createdAt", c."lastActiveAt",
             ARRAY(
               SELECT pi."interestId" FROM "ProfileInterest" pi
               WHERE pi."profileId" = c."userId" ORDER BY pi."interestId"
             ) AS "interestIds"
      FROM (
        SELECT u.id AS "userId",
               u."lastActiveAt",
               p."createdAt",
               p.goal::text AS goal,
               p."ageMin",
               p."ageMax",
               -- повних років, як calculateAge: age() дає інтервал, з нього беремо роки
               date_part('year', age(${todayUtc()}::date, u."birthDate"))::int AS age,
               -- гаверсинус (3.1); LEAST(1, …) — щоб похибка округлення не дала asin(1.0000001)
               2 * ${EARTH_RADIUS_KM} * asin(LEAST(1, sqrt(
                 power(sin(radians(p.latitude - ${lat}) / 2), 2) +
                 cos(radians(${lat})) * cos(radians(p.latitude)) *
                 power(sin(radians(p.longitude - ${lng}) / 2), 2)
               ))) AS "distanceKm"
        FROM "User" u
        JOIN "Profile" p ON p."userId" = u.id                -- лише ті, хто має анкету
        WHERE u.role = 'USER'
          AND u.status = 'ACTIVE'
          AND u.id <> ${user.id}
          -- стать: кандидат підходить користувачу і користувач — кандидату (null = будь-яка)
          AND (${user.preferredGender}::text IS NULL OR u.gender::text = ${user.preferredGender})
          AND (p."preferredGender" IS NULL OR p."preferredGender"::text = ${user.gender})
          -- ціль: лише сумісні (G > 0)
          AND p.goal::text IN (${Prisma.join(goals)})
          -- користувач ще не оцінював кандидата
          AND NOT EXISTS (
            SELECT 1 FROM "Interaction" i
            WHERE i."fromUserId" = ${user.id} AND i."toUserId" = u.id
          )
          -- і не має з ним пари, навіть видаленої (deletedAt не null)
          AND NOT EXISTS (
            SELECT 1 FROM "Match" m
            WHERE (m."userAId" = ${user.id} AND m."userBId" = u.id)
               OR (m."userBId" = ${user.id} AND m."userAId" = u.id)
          )
      ) c
      -- вік і відстань рахуються в підзапиті, тому фільтр за ними — тут
      WHERE c.age BETWEEN ${ageMin} AND ${ageMax}
        AND ${user.age} BETWEEN c."ageMin" AND c."ageMax"
        AND c."distanceKm" <= ${radiusKm}
    `;
  }
}
