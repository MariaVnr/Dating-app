import {
  UA_CITIES,
  calculateAge,
  createProfileSchema,
  profileBasicsSchema,
  updateProfileSchema,
} from '@dating/shared';
import { z } from 'zod';

/** Правильна анкета; у тестах змінюємо одне поле й дивимось, на якому полі помилка. */
const valid = {
  name: 'Марія',
  city: 'Київ',
  bio: '',
  goal: 'FRIENDSHIP',
  interestIds: [1, 2, 3],
  preferredGender: null,
  ageMin: 20,
  ageMax: 30,
};

/** Поля з помилками після safeParse (порожньо — дані правильні). */
function errorFields(schema: z.ZodType, data: unknown): string[] {
  const result = schema.safeParse(data);
  return result.success ? [] : Object.keys(z.flattenError(result.error).fieldErrors);
}

describe('UA_CITIES', () => {
  it('24 міста без повторів, координати в межах України', () => {
    expect(UA_CITIES).toHaveLength(24);
    expect(new Set(UA_CITIES.map((c) => c.name)).size).toBe(24);
    for (const c of UA_CITIES) {
      expect(c.lat).toBeGreaterThan(44);
      expect(c.lat).toBeLessThan(53);
      expect(c.lng).toBeGreaterThan(22);
      expect(c.lng).toBeLessThan(41);
    }
  });
});

describe('createProfileSchema', () => {
  it('приймає правильну анкету; «про себе» обрізається від пробілів', () => {
    const result = createProfileSchema.parse({ ...valid, bio: '  Привіт  ' });
    expect(result.bio).toBe('Привіт');
  });

  it.each([
    ['місто не зі списку', { city: 'Москва' }, 'city'],
    ['bio довше 500 символів', { bio: 'а'.repeat(501) }, 'bio'],
    ['ціль не з DATING_GOALS', { goal: 'MARRIAGE' }, 'goal'],
    ['менше 3 інтересів', { interestIds: [1, 2] }, 'interestIds'],
    [
      'більше 15 інтересів',
      { interestIds: Array.from({ length: 16 }, (_, i) => i + 1) },
      'interestIds',
    ],
    ['повтори в інтересах', { interestIds: [1, 1, 2] }, 'interestIds'],
    ['вік партнера < 18', { ageMin: 17 }, 'ageMin'],
    ['вік партнера > 99', { ageMax: 100 }, 'ageMax'],
    ['ageMin > ageMax', { ageMin: 40, ageMax: 30 }, 'ageMax'],
  ])('відхиляє: %s', (_title, patch, field) => {
    expect(errorFields(createProfileSchema, { ...valid, ...patch })).toEqual([field]);
  });

  it('ageMin = ageMax дозволено', () => {
    expect(errorFields(createProfileSchema, { ...valid, ageMin: 25, ageMax: 25 })).toEqual([]);
  });

  it('усі поля обовʼязкові (крім значення null у preferredGender)', () => {
    expect(errorFields(createProfileSchema, {})).toEqual(
      expect.arrayContaining(['name', 'city', 'bio', 'goal', 'interestIds', 'preferredGender']),
    );
  });
});

describe('updateProfileSchema', () => {
  it('приймає порожній обʼєкт і окремі поля', () => {
    expect(errorFields(updateProfileSchema, {})).toEqual([]);
    expect(errorFields(updateProfileSchema, { city: 'Львів' })).toEqual([]);
  });

  it('діапазон перевіряє лише тоді, коли передано обидві межі', () => {
    expect(errorFields(updateProfileSchema, { ageMin: 50 })).toEqual([]);
    expect(errorFields(updateProfileSchema, { ageMin: 50, ageMax: 30 })).toEqual(['ageMax']);
  });
});

describe('calculateAge', () => {
  const birth = new Date('2000-05-10');

  it('рахує повні роки: до дня народження — на рік менше', () => {
    expect(calculateAge(birth, new Date('2026-05-09'))).toBe(25);
    expect(calculateAge(birth, new Date('2026-05-10'))).toBe(26);
    expect(calculateAge(birth, new Date('2026-12-31'))).toBe(26);
  });

  it('народжені 29 лютого: у невисокосний рік рік додається з 1 березня', () => {
    const leap = new Date('2004-02-29');
    expect(calculateAge(leap, new Date('2023-02-28'))).toBe(18);
    expect(calculateAge(leap, new Date('2023-03-01'))).toBe(19);
  });
});

describe('calculateAge — день народження відносно сьогодні', () => {
  const now = new Date('2026-12-11T12:00:00Z');

  it('день народження сьогодні — рік уже додано', () => {
    expect(calculateAge(new Date('2000-12-11'), now)).toBe(26);
  });

  it('день народження завтра — ще на рік менше', () => {
    expect(calculateAge(new Date('2000-12-12'), now)).toBe(25);
  });

  it('18 років сьогодні — уже можна реєструватись; завтра — ще ні', () => {
    expect(calculateAge(new Date('2008-12-11'), now)).toBe(18);
    expect(calculateAge(new Date('2008-12-12'), now)).toBe(17);
  });
});

describe('profileBasicsSchema (частина 1 форми)', () => {
  it('перевіряє лише ім’я, місто й «про себе»', () => {
    expect(profileBasicsSchema.safeParse({ name: 'Марія', city: 'Київ', bio: '' }).success).toBe(
      true,
    );
    expect(errorFields(profileBasicsSchema, { name: 'М', city: '', bio: '' })).toEqual([
      'name',
      'city',
    ]);
  });
});
