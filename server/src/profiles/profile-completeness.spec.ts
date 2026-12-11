import { profileCompleteness } from '@dating/shared';

const full = { photos: 4, bioLength: 50, interests: 5 };

describe('profileCompleteness', () => {
  it('усе заповнено — 100 %, підказки немає', () => {
    expect(profileCompleteness(full)).toEqual({ percent: 100, hint: null });
  });

  it.each([
    [0, 60, 'Додайте ще 4 фото'],
    [1, 70, 'Додайте ще 3 фото'],
    [3, 90, 'Додайте ще 1 фото'],
    [4, 100, null],
    [6, 100, null], // більше 4 фото балів не додає
  ])('%i фото — %i %%', (photos, percent, hint) => {
    expect(profileCompleteness({ ...full, photos })).toEqual({ percent, hint });
  });

  it.each([
    [0, 80, 'Додайте кілька речень про себе'],
    [1, 90, 'Розкажіть про себе трохи більше - від 50 символів'],
    [49, 90, 'Розкажіть про себе трохи більше - від 50 символів'],
    [50, 100, null],
  ])('«Про себе» з %i символів — %i %%', (bioLength, percent, hint) => {
    expect(profileCompleteness({ ...full, bioLength })).toEqual({ percent, hint });
  });

  it.each([
    [2, 80, 'Оберіть ще 3 інтереси'],
    [3, 90, 'Оберіть ще 2 інтереси'],
    [4, 90, 'Оберіть ще 1 інтерес'],
    [5, 100, null],
  ])('%i інтересів — %i %%', (interests, percent, hint) => {
    expect(profileCompleteness({ ...full, interests })).toEqual({ percent, hint });
  });

  it('форма «інтересів» для 5 і більше', () => {
    expect(profileCompleteness({ ...full, interests: 0 }).hint).toBe('Оберіть ще 5 інтересів');
  });

  it('підказка — перший недолік: фото -> про себе -> інтереси', () => {
    const empty = { photos: 1, bioLength: 0, interests: 3 };
    expect(profileCompleteness(empty)).toEqual({ percent: 40, hint: 'Додайте ще 3 фото' });
    expect(profileCompleteness({ ...empty, photos: 4 }).hint).toBe(
      'Додайте кілька речень про себе',
    );
    expect(profileCompleteness({ ...empty, photos: 4, bioLength: 80 }).hint).toBe(
      'Оберіть ще 2 інтереси',
    );
  });
});
