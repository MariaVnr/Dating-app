import { calculateAge, PARTNER_AGE_MAX, PARTNER_AGE_MIN } from '@dating/shared';
import type { Me } from '../../api/auth';
import type { ProfileFormValues } from '../../components/profile-form/values';

/**
 * Дані обох частин анкети. Живуть у батьківській сторінці (OnboardingPage),
 * тому перехід «Назад» з частини 2 нічого не втрачає. Поля — ті самі, що й у «Мій профіль».
 */
export type OnboardingForm = ProfileFormValues;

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
