import { IMPORTANCE_DEFAULTS, UA_CITIES } from '@dating/shared';
import {
  activityScore,
  ageScore,
  alpha,
  collaborativeEnabled,
  collaborativeScores,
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

const city = (name: string) => UA_CITIES.find((c) => c.name === name)!;
const now = new Date('2026-12-11T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

describe('haversineKm (3.1)', () => {
  it('Київ — Львів ≈ 470 км', () => {
    expect(haversineKm(city('Київ'), city('Львів'))).toBeGreaterThan(460);
    expect(haversineKm(city('Київ'), city('Львів'))).toBeLessThan(480);
  });

  it('те саме місто — 0; відстань симетрична', () => {
    expect(haversineKm(city('Одеса'), city('Одеса'))).toBe(0);
    expect(haversineKm(city('Київ'), city('Харків'))).toBeCloseTo(
      haversineKm(city('Харків'), city('Київ')),
      9,
    );
  });
});

describe('jaccard (3.3)', () => {
  it('3 спільні з 6 і 6 → 3 / 9', () => {
    expect(jaccard([1, 2, 3, 4, 5, 6], [1, 2, 3, 7, 8, 9])).toBeCloseTo(3 / 9);
  });
  it('однакові множини → 1, без спільних → 0', () => {
    expect(jaccard([1, 2], [2, 1])).toBe(1);
    expect(jaccard([1], [2])).toBe(0);
  });
  it('дві порожні множини → 0 (а не ділення на 0)', () => {
    expect(jaccard([], [])).toBe(0);
  });
});

describe('GOAL_COMPATIBILITY (таблиця 3.1)', () => {
  it('однакові цілі — 1; серйозні + без зобовʼязань — 0; спілкування з будь-чим — 0,5', () => {
    expect(GOAL_COMPATIBILITY.FRIENDSHIP.FRIENDSHIP).toBe(1);
    expect(GOAL_COMPATIBILITY.SERIOUS_RELATIONSHIP.CASUAL_DATING).toBe(0);
    expect(GOAL_COMPATIBILITY.SERIOUS_RELATIONSHIP.COMMUNICATION).toBe(0.5);
    expect(GOAL_COMPATIBILITY.COMMUNICATION.FRIENDSHIP).toBe(0.5);
  });
  it('матриця симетрична', () => {
    for (const [u, row] of Object.entries(GOAL_COMPATIBILITY)) {
      for (const [c, value] of Object.entries(row)) {
        expect(
          GOAL_COMPATIBILITY[c as keyof typeof GOAL_COMPATIBILITY][u as keyof typeof row],
        ).toBe(value);
      }
    }
  });
});

describe('distanceScore (3.4)', () => {
  it('12 км при радіусі 50 → 0,76; 0 км → 1; на межі → 0', () => {
    expect(distanceScore(12, 50)).toBeCloseTo(0.76);
    expect(distanceScore(0, 50)).toBe(1);
    expect(distanceScore(50, 50)).toBe(0);
  });
  it('далі за радіус (після послаблення фільтрів) — 0, а не відʼємне', () => {
    expect(distanceScore(80, 50)).toBe(0);
  });
});

describe('ageScore (3.5)', () => {
  it('24 і 26 при діапазоні 18–30 → 1 − 2/12', () => {
    expect(ageScore(24, 26, 18, 30)).toBeCloseTo(1 - 2 / 12);
  });
  it('різниця більша за ширину діапазону — 0, а не відʼємне', () => {
    expect(ageScore(20, 40, 18, 30)).toBe(0);
  });
  it('діапазон з одного року: рівний вік → 1, інакше 0', () => {
    expect(ageScore(25, 25, 25, 25)).toBe(1);
    expect(ageScore(24, 25, 25, 25)).toBe(0);
  });
});

describe('activityScore і newBonus', () => {
  it('активність: ≤ 3 доби → 1, більше → 0', () => {
    expect(activityScore(daysAgo(1), now)).toBe(1);
    expect(activityScore(daysAgo(3), now)).toBe(1);
    expect(activityScore(daysAgo(3.01), now)).toBe(0);
  });
  it('бонус нової анкети: < 3 діб → 0,1, рівно 3 доби і більше → 0', () => {
    expect(newBonus(daysAgo(2), now)).toBe(0.1);
    expect(newBonus(daysAgo(3), now)).toBe(0);
    expect(newBonus(daysAgo(10), now)).toBe(0);
  });
});

describe('weightsFromImportance (таблиця 3.2)', () => {
  it('за замовчуванням — рівно 0,35 / 0,30 / 0,20 / 0,10 / 0,05', () => {
    const w = weightsFromImportance(IMPORTANCE_DEFAULTS);
    expect(w.interests).toBeCloseTo(0.35, 10);
    expect(w.goal).toBeCloseTo(0.3, 10);
    expect(w.distance).toBeCloseTo(0.2, 10);
    expect(w.age).toBe(0.1);
    expect(w.activity).toBe(0.05);
  });
  it('будь-які значення — сума всіх ваг 1', () => {
    const w = weightsFromImportance({ interests: 100, goal: 0, distance: 25 });
    expect(w.interests + w.goal + w.distance + w.age + w.activity).toBeCloseTo(1, 10);
    expect(w.goal).toBe(0);
    expect(w.interests).toBeCloseTo(0.68); // 100/125 · 0,85
  });
});

describe('contentScore (3.2) — приклад із ПЗ', () => {
  it('I = 3/9, G = 1, d = 12 при r = 50, вік 24/26 при 18–30, активний, не новий → S ≈ 0,70', () => {
    const s = contentScore(
      {
        interests: jaccard([1, 2, 3, 4, 5, 6], [1, 2, 3, 7, 8, 9]),
        goal: GOAL_COMPATIBILITY.SERIOUS_RELATIONSHIP.SERIOUS_RELATIONSHIP,
        distance: distanceScore(12, 50),
        age: ageScore(24, 26, 18, 30),
        activity: activityScore(daysAgo(1), now),
        bonus: newBonus(daysAgo(10), now),
      },
      weightsFromImportance(IMPORTANCE_DEFAULTS),
    );
    expect(s).toBeCloseTo(0.7, 2);
  });

  it('бонус нової анкети додається поверх зваженої суми', () => {
    const parts = { interests: 0, goal: 0, distance: 0, age: 0, activity: 0, bonus: 0.1 };
    expect(contentScore(parts, weightsFromImportance(IMPORTANCE_DEFAULTS))).toBeCloseTo(0.1);
  });
});

describe('alpha (3.8) і hybrid (3.7)', () => {
  it('до 20 оцінок α = 1; 20 → 1; 45 → 0,5; від 55 — не менше 0,3', () => {
    expect(alpha(0)).toBe(1);
    expect(alpha(19)).toBe(1);
    expect(alpha(20)).toBe(1);
    expect(alpha(45)).toBeCloseTo(0.5);
    expect(alpha(55)).toBeCloseTo(0.3);
    expect(alpha(500)).toBe(0.3);
  });
  it('H = α·S + (1 − α)·CF', () => {
    expect(hybrid(0.8, 0.4, 1)).toBe(0.8);
    expect(hybrid(0.8, 0.4, 0.5)).toBeCloseTo(0.6);
  });
  it('колаборативна частина — від 20 оцінок і 3 лайків', () => {
    expect(collaborativeEnabled(20, 3)).toBe(true);
    expect(collaborativeEnabled(19, 10)).toBe(false);
    expect(collaborativeEnabled(40, 2)).toBe(false);
  });
});

describe('collaborativeScores (3.6)', () => {
  const userLikes = ['a', 'b', 'c'];
  const neighbours = new Map([
    ['v1', new Set(['a', 'b', 'x'])],
    ['v2', new Set(['c', 'y'])],
    ['v3', new Set(['x', 'z'])],
  ]);

  it('CF = Σ sim·l / Σ sim по сусідах', () => {
    const cf = collaborativeScores(userLikes, neighbours, ['x', 'y', 'z', 'w']);
    expect(cf.get('x')).toBeCloseTo(0.5 / 0.75); // лайкнув лише v1 -> 2/3
    expect(cf.get('y')).toBeCloseTo(0.25 / 0.75); // лайкнув лише v2-> 1/3
    expect(cf.get('z')).toBe(0); // лайк v3 не враховується: v3 не сусід
    expect(cf.get('w')).toBe(0); // ніхто не лайкнув
  });

  it('береться лише k найсхожіших сусідів', () => {
    const cf = collaborativeScores(userLikes, neighbours, ['x', 'y'], 1); // лише v1
    expect(cf.get('x')).toBe(1);
    expect(cf.get('y')).toBe(0);
  });

  it('немає сусідів — CF = 0 для всіх', () => {
    const cf = collaborativeScores(['q'], neighbours, ['x', 'y']);
    expect([...cf.values()]).toEqual([0, 0]);
  });
});

describe('reasonsFor', () => {
  const base = {
    commonInterests: 3,
    goal: 1,
    distanceKm: 12.4,
    active: true,
    candidateGender: 'FEMALE' as const,
  };

  it('не більше трьох, у порядку ваги критеріїв', () => {
    expect(reasonsFor(base)).toEqual([
      '3 спільні інтереси',
      'Однакова мета знайомства',
      '12 км від вас',
    ]);
  });

  it('те саме місто, часткова сумісність цілей, активність з узгодженням за статтю', () => {
    expect(
      reasonsFor({
        ...base,
        commonInterests: 0,
        goal: 0.5,
        distanceKm: 0,
        candidateGender: 'MALE',
      }),
    ).toEqual(['Сумісні цілі знайомства', 'В одному місті з вами', 'Нещодавно був онлайн']);
  });

  it.each([
    [1, '1 спільний інтерес'],
    [2, '2 спільні інтереси'],
    [5, '5 спільних інтересів'],
    [11, '11 спільних інтересів'],
    [12, '12 спільних інтересів'],
  ])('множина: %i', (n, text) => {
    expect(reasonsFor({ ...base, commonInterests: n })[0]).toBe(text);
  });
});
