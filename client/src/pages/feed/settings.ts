import {
  DISTANCE_MAX_KM,
  PARTNER_AGE_MAX,
  PARTNER_AGE_MIN,
  type RecommendationSettings,
} from '@dating/shared';

/** Рядок з усіх значень критеріїв: однакові критерії — однаковий рядок (для порівняння і key). */
export const settingsKey = (s: RecommendationSettings) =>
  JSON.stringify([
    s.preferredGender,
    s.ageMin,
    s.ageMax,
    s.maxDistanceKm,
    s.importance.interests,
    s.importance.goal,
    s.importance.distance,
  ]);

/** «Розширити критерії» (06c): радіус +50 км, вік +-2 роки — у межах 10–500 км і 18–99 років. */
export function expandSettings(s: RecommendationSettings): RecommendationSettings {
  return {
    ...s,
    maxDistanceKm: Math.min(DISTANCE_MAX_KM, s.maxDistanceKm + 50),
    ageMin: Math.max(PARTNER_AGE_MIN, s.ageMin - 2),
    ageMax: Math.min(PARTNER_AGE_MAX, s.ageMax + 2),
  };
}
