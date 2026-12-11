import type { DatingGoal, Gender, ImportanceSettings } from '@dating/shared';

// ---------- Відстань ----------

export const EARTH_RADIUS_KM = 6371;

export interface GeoPoint {
  lat: number; // широта, градуси
  lng: number; // довгота, градуси
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Формула гаверсинуса — відстань по поверхні Землі між двома точками
 */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dPhi = toRad(b.lat - a.lat);
  const dLambda = toRad(b.lng - a.lng);
  const h =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function distanceScore(distanceKm: number, radiusKm: number): number {
  return Math.max(0, 1 - distanceKm / radiusKm);
}

// ---------- Інтереси ----------

export function jaccard<T>(a: Iterable<T>, b: Iterable<T>): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let common = 0;
  for (const x of setA) if (setB.has(x)) common++;
  const union = setA.size + setB.size - common;
  return union === 0 ? 0 : common / union;
}

// ---------- Цілі G ----------

/**
 * Матриця сумісності цілей
 */
export const GOAL_COMPATIBILITY: Record<DatingGoal, Record<DatingGoal, number>> = {
  SERIOUS_RELATIONSHIP: {
    SERIOUS_RELATIONSHIP: 1,
    CASUAL_DATING: 0,
    FRIENDSHIP: 0,
    COMMUNICATION: 0.5,
  },
  CASUAL_DATING: { SERIOUS_RELATIONSHIP: 0, CASUAL_DATING: 1, FRIENDSHIP: 0, COMMUNICATION: 0.5 },
  FRIENDSHIP: { SERIOUS_RELATIONSHIP: 0, CASUAL_DATING: 0, FRIENDSHIP: 1, COMMUNICATION: 0.5 },
  COMMUNICATION: {
    SERIOUS_RELATIONSHIP: 0.5,
    CASUAL_DATING: 0.5,
    FRIENDSHIP: 0.5,
    COMMUNICATION: 1,
  },
};

// ---------- Вік A ----------

/** Обмежує число межами [min, max]. */
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export function ageScore(ageUser: number, ageCandidate: number, min: number, max: number): number {
  if (max === min) return ageUser === ageCandidate ? 1 : 0;
  return clamp(1 - Math.abs(ageUser - ageCandidate) / (max - min), 0, 1);
}

// ---------- Активність R і бонус нової анкети B ----------

const DAY_MS = 24 * 60 * 60 * 1000;
/** R = 1, якщо кандидат заходив протягом останніх трьох діб. */
export const ACTIVE_DAYS = 3;
/** B = 0,1 для анкет, зареєстрованих менше трьох діб тому (холодний старт). */
export const NEW_PROFILE_DAYS = 3;
export const NEW_PROFILE_BONUS = 0.1;

export function activityScore(lastActiveAt: Date, now: Date): number {
  return now.getTime() - lastActiveAt.getTime() <= ACTIVE_DAYS * DAY_MS ? 1 : 0;
}

export function newBonus(createdAt: Date, now: Date): number {
  return now.getTime() - createdAt.getTime() < NEW_PROFILE_DAYS * DAY_MS ? NEW_PROFILE_BONUS : 0;
}

// ---------- Ваги і контентна оцінка S----------

/** Сталі ваги віку й активності; користувач їх не змінює. */
export const AGE_WEIGHT = 0.1;
export const ACTIVITY_WEIGHT = 0.05;
/** Решта суми 1 ділиться між трьома критеріями, які налаштовує користувач. */
const ADJUSTABLE_TOTAL = 1 - AGE_WEIGHT - ACTIVITY_WEIGHT; // 0,85

export interface Weights {
  interests: number; // wI
  goal: number; // wG
  distance: number; // wD
  age: number; // wA
  activity: number; // wR
}

export function weightsFromImportance(importance: ImportanceSettings): Weights {
  const sum = importance.interests + importance.goal + importance.distance;
  const share = (value: number) => (sum === 0 ? 1 / 3 : value / sum) * ADJUSTABLE_TOTAL;
  return {
    interests: share(importance.interests),
    goal: share(importance.goal),
    distance: share(importance.distance),
    age: AGE_WEIGHT,
    activity: ACTIVITY_WEIGHT,
  };
}

/** Часткові оцінки кандидата (усі від 0 до 1) і бонус B. */
export interface ScoreParts {
  interests: number; // I
  goal: number; // G
  distance: number; // D
  age: number; // A
  activity: number; // R
  bonus: number; // B
}

export function contentScore(parts: ScoreParts, weights: Weights): number {
  return (
    weights.interests * parts.interests +
    weights.goal * parts.goal +
    weights.distance * parts.distance +
    weights.age * parts.age +
    weights.activity * parts.activity +
    parts.bonus
  );
}

// ---------- Гібридна оцінка H ----------

/** Колаборативна фільтрація вмикається від 20 оцінок і 3 лайків; сусідів k = 20. */
export const CF_MIN_RATINGS = 20;
export const CF_MIN_LIKES = 3;
export const CF_NEIGHBOURS = 20;
const ALPHA_MIN = 0.3;

export function collaborativeEnabled(ratings: number, likes: number): boolean {
  return ratings >= CF_MIN_RATINGS && likes >= CF_MIN_LIKES;
}

export function alpha(n: number): number {
  return n < CF_MIN_RATINGS ? 1 : Math.max(ALPHA_MIN, 1 - (n - CF_MIN_RATINGS) / 50);
}

/** (3.7) H = α·S + (1 − α)·CF. */
export function hybrid(s: number, cf: number, a: number): number {
  return a * s + (1 - a) * cf;
}

/**
 * Колаборативна оцінка кожного кандидата
 */
export function collaborativeScores(
  userLikes: Iterable<string>,
  neighbourLikes: Map<string, Set<string>>,
  candidateIds: string[],
  k: number = CF_NEIGHBOURS,
): Map<string, number> {
  const mine = new Set(userLikes);
  // k сусідів з найбільшою схожістю; sim = 0 — не сусід (жодного спільного лайку)
  const neighbours = [...neighbourLikes]
    .map(([id, likes]) => ({ id, likes, sim: jaccard(mine, likes) }))
    .filter((n) => n.sim > 0)
    .sort((a, b) => b.sim - a.sim || a.id.localeCompare(b.id)) // за id — щоб порядок був сталий
    .slice(0, k);

  const simSum = neighbours.reduce((sum, n) => sum + n.sim, 0);
  const scores = new Map<string, number>();
  for (const c of candidateIds) {
    const liked = neighbours.reduce((sum, n) => sum + (n.likes.has(c) ? n.sim : 0), 0);
    scores.set(c, simSum === 0 ? 0 : liked / simSum);
  }
  return scores;
}

/** Факти про пару, з яких складаються пояснення для картки. */
export interface MatchFacts {
  commonInterests: number;
  goal: number; // G
  distanceKm: number;
  active: boolean; // R = 1
  candidateGender: Gender; // для узгодження «була / був»
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** 1–3 найважливіші пояснення в порядку ваги критеріїв: інтереси, ціль, відстань, активність. */
export function reasonsFor(facts: MatchFacts): string[] {
  const reasons: string[] = [];
  const n = facts.commonInterests;
  if (n > 0) {
    reasons.push(`${n} ${plural(n, 'спільний інтерес', 'спільні інтереси', 'спільних інтересів')}`);
  }
  if (facts.goal === 1) reasons.push('Однакова мета знайомства');
  else if (facts.goal > 0) reasons.push('Сумісні цілі знайомства');

  // Координати беремо за містом, тому з одного міста відстань — 0
  const km = Math.round(facts.distanceKm);
  reasons.push(km < 1 ? 'В одному місті з вами' : `${km} км від вас`);

  if (facts.active) {
    reasons.push(`Нещодавно ${facts.candidateGender === 'FEMALE' ? 'була' : 'був'} онлайн`);
  }
  return reasons.slice(0, 3);
}
