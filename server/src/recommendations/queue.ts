import { PARTNER_AGE_MAX, PARTNER_AGE_MIN } from '@dating/shared';
import type { SearchOptions } from './candidate.repository';

export const QUEUE_SIZE = 20;
export const EXPLORE_COUNT = 4;
export const TOP_COUNT = QUEUE_SIZE - EXPLORE_COUNT; // 16

/** Послаблення радіуса — не далі за 100 км. */
const RELAXED_RADIUS_LIMIT_KM = 100;
const RELAXED_AGE_STEP = 2;

/**
 * Послаблені фільтри, коли кандидатів менше за QUEUE_SIZE:
 * радіус подвоюється, але не більше 100 км (і не менше за поточний — великий радіус не зменшуємо);
 * межі віку розширюються на 2 роки, не виходячи за 18–99.
 */
export function relaxSearch({ radiusKm, ageMin, ageMax }: SearchOptions): SearchOptions {
  return {
    radiusKm: Math.max(radiusKm, Math.min(radiusKm * 2, RELAXED_RADIUS_LIMIT_KM)),
    ageMin: Math.max(PARTNER_AGE_MIN, ageMin - RELAXED_AGE_STEP),
    ageMax: Math.min(PARTNER_AGE_MAX, ageMax + RELAXED_AGE_STEP),
  };
}

export interface QueueEntry<T> {
  item: T;
  explore: boolean;
}

export function composeQueue<T>(sorted: T[], random: () => number = Math.random): QueueEntry<T>[] {
  if (sorted.length <= QUEUE_SIZE) return sorted.map((item) => ({ item, explore: false }));

  const queue: QueueEntry<T>[] = sorted
    .slice(0, TOP_COUNT)
    .map((item) => ({ item, explore: false }));
  const rest = sorted.slice(TOP_COUNT);

  for (let i = 0; i < EXPLORE_COUNT; i++) {
    // splice(index, 1) — вийняти випадкову анкету з решти (щоб не взяти її двічі)
    const [item] = rest.splice(Math.floor(random() * rest.length), 1);
    // splice(index, 0, x) — вставити на випадкову позицію від 0 до кінця включно
    queue.splice(Math.floor(random() * (queue.length + 1)), 0, { item, explore: true });
  }
  return queue;
}
