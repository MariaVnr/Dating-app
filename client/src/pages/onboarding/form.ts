import {
  calculateAge,
  PARTNER_AGE_MAX,
  PARTNER_AGE_MIN,
  type CityName,
  type DatingGoal,
  type Gender,
} from '@dating/shared';
import type { Me } from '../../api/auth';

/**
 * Дані обох частин анкети. Живуть у батьківській сторінці (OnboardingPage),
 * тому перехід «Назад» з частини 2 нічого не втрачає.
 * Порожній рядок у city/goal — «ще не вибрано»: схема такого не пропустить.
 */
export interface OnboardingForm {
  name: string;
  city: CityName | '';
  bio: string;
  interestIds: number[];
  goal: DatingGoal | '';
  preferredGender: Gender | null; // null — «Усіх»
  ageMin: number;
  ageMax: number;
}

/** Обмежує число межами [min, max]. */
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Початкові значення: ім'я з реєстрації, вік партнера — власний вік ±5 (у межах 18–99). */
export function initialForm(me: Me): OnboardingForm {
  const age = calculateAge(new Date(me.birthDate));
  return {
    name: me.name,
    city: '',
    bio: '',
    interestIds: [],
    goal: '',
    preferredGender: null,
    ageMin: clamp(age - 5, PARTNER_AGE_MIN, PARTNER_AGE_MAX),
    ageMax: clamp(age + 5, PARTNER_AGE_MIN, PARTNER_AGE_MAX),
  };
}
