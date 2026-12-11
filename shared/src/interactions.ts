import { z } from 'zod';
import { INTERACTION_TYPES } from './enums.js';

/** POST /api/interactions — оцінка анкети (UC-07). */
export const createInteractionSchema = z.object({
  toUserId: z.uuid('Некоректний ідентифікатор анкети'),
  type: z.enum(INTERACTION_TYPES, 'Оцінка має бути LIKE або SKIP'),
});

export type CreateInteractionDto = z.infer<typeof createInteractionSchema>;

/** Відповідь на оцінку */
export interface InteractionResult {
  matched: boolean;
  matchId?: string;
  /** З ким пара: для вікна «Це взаємно!»; photoUrl — головне фото або null. */
  user?: { id: string; name: string; photoUrl: string | null };
}

/** Отриманий лайк (UC-14): той, хто лайкнув мене, а я його ще не оцінив(-ла). */
export interface LikeReceived {
  userId: string;
  name: string;
  age: number;
  city: string;
  distanceKm: number;
  /** Контентна оцінка S у відсотках, 0–100. */
  matchPercent: number;
  /** Головне фото; null — фото немає. */
  photoUrl: string | null;
  /** До двох назв спільних інтересів. */
  commonInterests: string[];
  /** Коли поставлено лайк (ISO-рядок). */
  likedAt: string;
  /** Лайк молодший за 3 доби. */
  isNew: boolean;
}

/** Відповідь GET /api/interactions/received. */
export interface ReceivedLikesResponse {
  items: LikeReceived[];
  total: number;
  newCount: number;
}
