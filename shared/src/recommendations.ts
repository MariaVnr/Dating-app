import { z } from 'zod';
import { GENDERS, type DatingGoal, type InteractionType } from './enums.js';
import { AGE_RANGE_MESSAGE, partnerAgeField } from './profile.js';

export const IMPORTANCE_DEFAULTS = { interests: 70, goal: 60, distance: 40 } as const;

/** Межі радіуса пошуку. */
export const DISTANCE_MIN_KM = 10;
export const DISTANCE_MAX_KM = 500;

const importanceValue = z
  .number('Вкажіть число')
  .int('Має бути цілим числом')
  .min(0, 'Від 0 до 100')
  .max(100, 'Від 0 до 100');

/** налаштування рекомендацій — кого шукаю, вік, радіус і важливість критеріїв. */
export const recommendationSettingsSchema = z
  .object({
    preferredGender: z.enum(GENDERS, 'Оберіть стать партнера').nullable(), // null — «усі»
    ageMin: partnerAgeField,
    ageMax: partnerAgeField,
    maxDistanceKm: z
      .number('Вкажіть радіус числом')
      .int('Радіус має бути цілим числом')
      .min(DISTANCE_MIN_KM, `Радіус пошуку - від ${DISTANCE_MIN_KM} до ${DISTANCE_MAX_KM} км`)
      .max(DISTANCE_MAX_KM, `Радіус пошуку - від ${DISTANCE_MIN_KM} до ${DISTANCE_MAX_KM} км`),
    importance: z
      .object({ interests: importanceValue, goal: importanceValue, distance: importanceValue })
      // Усі нулі — ваги нема на що нормувати (ділення на 0)
      .refine((i) => i.interests + i.goal + i.distance > 0, {
        message: 'Хоча б один критерій має бути важливим',
      }),
  })
  .refine((v) => v.ageMin <= v.ageMax, { path: ['ageMax'], message: AGE_RANGE_MESSAGE });

export type RecommendationSettings = z.infer<typeof recommendationSettingsSchema>;
export type ImportanceSettings = RecommendationSettings['importance'];

/** Картка анкети у стрічці. */
export interface RecommendationCard {
  userId: string;
  name: string;
  age: number;
  city: string;
  distanceKm: number;
  goal: DatingGoal;
  bio: string;
  /** Інтереси кандидата; common — є й у поточного користувача (підсвічуються). */
  interests: { id: number; name: string; common: boolean }[];
  /** Головне фото першим. */
  photos: { id: string; url: string }[];
  /** Підсумкова оцінка у відсотках, 0–100. */
  matchPercent: number;
  /** 1–3 пояснення «Чому ця анкета?». */
  reasons: string[];
}

/** Картка профілю (UC-06): GET /api/profiles/:userId. matchPercent — контентна оцінка S без CF. */
export interface ProfileDetails extends RecommendationCard {
  /** Заходив(-ла) протягом останніх трьох діб. */
  activeRecently: boolean;
  /** Моя оцінка цієї анкети; null — ще не оцінював(-ла). */
  myRating: InteractionType | null;
  /** Ця людина вже лайкнула мене. */
  likedMe: boolean;
  /** Пара (чат), якщо є і не видалена. */
  matchId: string | null;
}

/** Відповідь GET /api/recommendations/next. card: null — анкет немає. */
export interface NextRecommendationResponse {
  card: RecommendationCard | null;
  /** Скільки анкет ще лишилось у черзі після цієї. */
  remaining: number;
}
