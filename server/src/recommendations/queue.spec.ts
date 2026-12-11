import { composeQueue, EXPLORE_COUNT, QUEUE_SIZE, relaxSearch, TOP_COUNT } from './queue';

describe('relaxSearch', () => {
  it.each([
    [30, 60], // подвоєння
    [50, 100],
    [80, 100], // 160 обрізається до 100
    [200, 200], // радіус більший за 100 не зменшуємо
  ])('радіус %i км → %i км', (radiusKm, expected) => {
    expect(relaxSearch({ radiusKm, ageMin: 25, ageMax: 30 }).radiusKm).toBe(expected);
  });

  it('вік розширюється на 2 роки в межах 18–99', () => {
    expect(relaxSearch({ radiusKm: 50, ageMin: 25, ageMax: 30 })).toMatchObject({
      ageMin: 23,
      ageMax: 32,
    });
    expect(relaxSearch({ radiusKm: 50, ageMin: 19, ageMax: 98 })).toMatchObject({
      ageMin: 18,
      ageMax: 99,
    });
  });
});

describe('composeQueue', () => {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i); // 0 — найкраща оцінка

  it('≤ 20 кандидатів — усі за оцінкою, без випадкових', () => {
    const queue = composeQueue(range(7));
    expect(queue.map((e) => e.item)).toEqual(range(7));
    expect(queue.every((e) => !e.explore)).toBe(true);
  });

  it('передбачуваний random: 4 перші з решти вставлено на початок', () => {
    const queue = composeQueue(range(25), () => 0);
    expect(queue.map((e) => e.item)).toEqual([19, 18, 17, 16, ...range(16)]);
    expect(queue.slice(0, 4).every((e) => e.explore)).toBe(true);
  });

  it('16 найкращих у своєму порядку + 4 різні випадкові з решти', () => {
    for (let run = 0; run < 50; run++) {
      const queue = composeQueue(range(40));
      expect(queue).toHaveLength(QUEUE_SIZE);

      const top = queue.filter((e) => !e.explore).map((e) => e.item);
      expect(top).toEqual(range(TOP_COUNT));

      const explore = queue.filter((e) => e.explore).map((e) => e.item);
      expect(explore).toHaveLength(EXPLORE_COUNT);
      expect(new Set(explore).size).toBe(EXPLORE_COUNT);
      expect(explore.every((i) => i >= TOP_COUNT)).toBe(true);
    }
  });
});
