import { MESSAGE_MAX, sendMessageSchema } from '@dating/shared';

/** Помилки поля text (порожній масив — помилок немає). */
const textErrors = (value: unknown) => {
  const r = sendMessageSchema.safeParse({ text: value });
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('sendMessageSchema', () => {
  it('порожній рядок — «Повідомлення порожнє»', () => {
    expect(textErrors('')).toEqual(['Повідомлення порожнє']);
  });

  it('самі пробіли й переноси — теж порожнє (trim до перевірки довжини)', () => {
    expect(textErrors('   \n\t ')).toEqual(['Повідомлення порожнє']);
  });

  it(`рівно ${MESSAGE_MAX} символів — можна`, () => {
    expect(textErrors('a'.repeat(MESSAGE_MAX))).toEqual([]);
  });

  it(`${MESSAGE_MAX + 1} символ — «Не більше 1000 символів»`, () => {
    expect(textErrors('a'.repeat(MESSAGE_MAX + 1))).toEqual(['Не більше 1000 символів']);
  });

  it('пробіли по краях обрізаються, всередині — лишаються', () => {
    expect(sendMessageSchema.parse({ text: '  Привіт,  як ти? \n' })).toEqual({
      text: 'Привіт,  як ти?',
    });
  });

  it('пробіли по краях не зараховуються в ліміт', () => {
    expect(textErrors(`  ${'a'.repeat(MESSAGE_MAX)}  `)).toEqual([]);
  });

  it('не рядок — помилка', () => {
    expect(textErrors(42)).toEqual(['Повідомлення має бути текстом']);
  });
});
