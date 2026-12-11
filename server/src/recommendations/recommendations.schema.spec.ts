import {
  AGE_RANGE_MESSAGE,
  IMPORTANCE_DEFAULTS,
  recommendationSettingsSchema,
} from '@dating/shared';
import { z } from 'zod';

const valid = {
  preferredGender: null,
  ageMin: 20,
  ageMax: 30,
  maxDistanceKm: 50,
  importance: { ...IMPORTANCE_DEFAULTS },
};

/** Помилки по полях після safeParse (порожньо — дані правильні). */
function errors(data: unknown): Record<string, string[] | undefined> {
  const result = recommendationSettingsSchema.safeParse(data);
  return result.success ? {} : z.flattenError(result.error).fieldErrors;
}

describe('recommendationSettingsSchema', () => {
  it('приймає правильні налаштування; preferredGender може бути null («усі»)', () => {
    expect(errors(valid)).toEqual({});
    expect(errors({ ...valid, preferredGender: 'FEMALE' })).toEqual({});
  });

  it.each([9, 501])('радіус %s км — помилка з межами', (maxDistanceKm) => {
    expect(errors({ ...valid, maxDistanceKm }).maxDistanceKm).toEqual([
      'Радіус пошуку - від 10 до 500 км',
    ]);
  });

  it('дробовий радіус — помилка', () => {
    expect(errors({ ...valid, maxDistanceKm: 50.5 }).maxDistanceKm).toHaveLength(1);
  });

  it('межі радіуса 10 і 500 дозволені', () => {
    expect(errors({ ...valid, maxDistanceKm: 10 })).toEqual({});
    expect(errors({ ...valid, maxDistanceKm: 500 })).toEqual({});
  });

  it('ageMin > ageMax — помилка на ageMax з AGE_RANGE_MESSAGE', () => {
    expect(errors({ ...valid, ageMin: 40, ageMax: 30 })).toEqual({ ageMax: [AGE_RANGE_MESSAGE] });
  });

  it('вік поза 18–99 — помилка', () => {
    expect(errors({ ...valid, ageMin: 17 })).toHaveProperty('ageMin');
    expect(errors({ ...valid, ageMax: 100 })).toHaveProperty('ageMax');
  });

  it('важливість — цілі 0–100', () => {
    expect(
      errors({ ...valid, importance: { interests: 101, goal: 0, distance: 0 } }),
    ).toHaveProperty('importance');
    expect(
      errors({ ...valid, importance: { interests: 1.5, goal: 0, distance: 0 } }),
    ).toHaveProperty('importance');
  });

  it('усі критерії 0 — «Хоча б один критерій має бути важливим»', () => {
    expect(errors({ ...valid, importance: { interests: 0, goal: 0, distance: 0 } })).toEqual({
      importance: ['Хоча б один критерій має бути важливим'],
    });
  });

  it('один ненульовий критерій — достатньо', () => {
    expect(errors({ ...valid, importance: { interests: 0, goal: 0, distance: 5 } })).toEqual({});
  });
});
