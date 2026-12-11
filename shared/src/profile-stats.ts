import { plural } from './plural.js';

export const COMPLETENESS_PHOTOS = 4;
export const COMPLETENESS_BIO_CHARS = 50;
export const COMPLETENESS_INTERESTS = 5;

const BASE_POINTS = 20;
const POINTS_PER_PHOTO = 10;
const BIO_FULL = 20;
const BIO_SHORT = 10;
const INTERESTS_FULL = 20;
const INTERESTS_SOME = 10;
const INTERESTS_SOME_MIN = 3;

export interface CompletenessInput {
  photos: number;
  bioLength: number;
  interests: number;
}

export interface Completeness {
  percent: number;
  hint: string | null;
}

export function profileCompleteness({
  photos,
  bioLength,
  interests,
}: CompletenessInput): Completeness {
  const photoPoints = Math.min(photos, COMPLETENESS_PHOTOS) * POINTS_PER_PHOTO;
  const bioPoints = bioLength >= COMPLETENESS_BIO_CHARS ? BIO_FULL : bioLength > 0 ? BIO_SHORT : 0;
  const interestPoints =
    interests >= COMPLETENESS_INTERESTS
      ? INTERESTS_FULL
      : interests >= INTERESTS_SOME_MIN
        ? INTERESTS_SOME
        : 0;

  return {
    percent: BASE_POINTS + photoPoints + bioPoints + interestPoints,
    hint: completenessHint({ photos, bioLength, interests }),
  };
}

function completenessHint({ photos, bioLength, interests }: CompletenessInput): string | null {
  if (photos < COMPLETENESS_PHOTOS) {
    return `Додайте ще ${COMPLETENESS_PHOTOS - photos} фото`;
  }
  if (bioLength === 0) return 'Додайте кілька речень про себе';
  if (bioLength < COMPLETENESS_BIO_CHARS) {
    return `Розкажіть про себе трохи більше - від ${COMPLETENESS_BIO_CHARS} символів`;
  }
  if (interests < COMPLETENESS_INTERESTS) {
    const n = COMPLETENESS_INTERESTS - interests;
    return `Оберіть ще ${n} ${plural(n, 'інтерес', 'інтереси', 'інтересів')}`;
  }
  return null;
}

// ---------- Статистика за тиждень ----------

export interface Trend {
  current: number;
  previous: number;
}

/** GET /api/profiles/me/stats. */
export interface ProfileStats {
  completeness: Completeness;
  week: { views: Trend; likes: Trend; matches: Trend };
}
