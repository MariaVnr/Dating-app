import { adminComplaintsQuerySchema, adminUsersQuerySchema, blockUserSchema } from '@dating/shared';

const errors = (schema: { safeParse: (v: unknown) => unknown }, value: unknown) => {
  const r = schema.safeParse(value) as
    | { success: true }
    | { success: false; error: { flatten: () => { fieldErrors: Record<string, string[]> } } };
  return r.success ? {} : r.error.flatten().fieldErrors;
};

describe('blockUserSchema', () => {
  it('тимчасове на 7 днів з коментарем (обрізається)', () => {
    expect(
      blockUserSchema.parse({ type: 'TEMPORARY', days: 7, reason: 'SPAM', comment: '  реклама ' }),
    ).toEqual({ type: 'TEMPORARY', days: 7, reason: 'SPAM', comment: 'реклама' });
  });

  it('безстрокове без days і без коментаря', () => {
    expect(errors(blockUserSchema, { type: 'PERMANENT', reason: 'FAKE_PROFILE' })).toEqual({});
  });

  it('тимчасове без строку — «Вкажіть строк блокування»', () => {
    expect(errors(blockUserSchema, { type: 'TEMPORARY', reason: 'SPAM' }).days).toEqual([
      'Вкажіть строк блокування',
    ]);
  });

  it('безстрокове зі строком — помилка на days', () => {
    expect(
      errors(blockUserSchema, { type: 'PERMANENT', days: 7, reason: 'SPAM' }).days,
    ).toHaveLength(1);
  });

  it.each([0, 366, 1.5])('строк %p днів — помилка', (days) => {
    expect(errors(blockUserSchema, { type: 'TEMPORARY', days, reason: 'SPAM' }).days).toBeDefined();
  });

  it('невідомі тип і причина, коментар довший за 500 — помилки', () => {
    const e = errors(blockUserSchema, {
      type: 'FOREVER',
      reason: 'BORING',
      comment: 'а'.repeat(501),
    });
    expect(Object.keys(e).sort()).toEqual(['comment', 'reason', 'type']);
  });
});

describe('запити списків адміністратора', () => {
  it('користувачі: значення за замовчуванням і перетворення рядків з query на числа', () => {
    expect(adminUsersQuerySchema.parse({})).toEqual({ status: 'ALL', page: 1 });
    expect(adminUsersQuerySchema.parse({ q: ' олена ', minComplaints: '2', page: '3' })).toEqual({
      q: 'олена',
      status: 'ALL',
      minComplaints: 2,
      page: 3,
    });
  });

  it('користувачі: сторінка 0, невідомий статус, від’ємна кількість скарг — помилки', () => {
    const e = errors(adminUsersQuerySchema, { page: '0', status: 'DELETED', minComplaints: '-1' });
    expect(Object.keys(e).sort()).toEqual(['minComplaints', 'page', 'status']);
  });

  it('скарги: за замовчуванням — нові (PENDING), сторінка 1', () => {
    expect(adminComplaintsQuerySchema.parse({})).toEqual({ status: 'PENDING', page: 1 });
    expect(errors(adminComplaintsQuerySchema, { status: 'CLOSED', reason: 'SPAM' })).toEqual({});
    expect(errors(adminComplaintsQuerySchema, { reason: 'BORING' }).reason).toBeDefined();
  });
});
