import type {
  CityName,
  CreateProfileDto,
  DatingGoal,
  Gender,
  ProfileView,
  UpdateProfileDto,
} from '@dating/shared';

/**
 * Значення полів анкети у формі (створення й редагування).
 * Порожній рядок у city/goal — «ще не вибрано»: схема такого не пропустить.
 */
export interface ProfileFormValues {
  name: string;
  city: CityName | '';
  bio: string;
  interestIds: number[];
  goal: DatingGoal | '';
  preferredGender: Gender | null; // null — «Усіх»
  ageMin: number;
  ageMax: number;
}

/** Збережена анкета з сервера → значення форми. */
export function fromProfileView(view: ProfileView): ProfileFormValues {
  return {
    name: view.name,
    city: view.city as CityName, // сервер зберігає лише назви з UA_CITIES
    bio: view.bio,
    interestIds: view.interests.map((i) => i.id),
    goal: view.goal,
    preferredGender: view.preferredGender,
    ageMin: view.ageMin,
    ageMax: view.ageMax,
  };
}

/** Однакові значення? Масив інтересів порівнюємо без урахування порядку. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x) => b.includes(x));
  }
  return a === b;
}

/**
 * Лише змінені поля — для PATCH (UC-04): сервер оновлює тільки те, що прийшло.
 * Порожній результат — змін немає.
 */
export function changedFields(
  saved: ProfileFormValues,
  current: ProfileFormValues | CreateProfileDto,
): UpdateProfileDto {
  const dto: Record<string, unknown> = {};
  for (const key of Object.keys(saved) as (keyof ProfileFormValues)[]) {
    if (!same(saved[key], current[key])) dto[key] = current[key];
  }
  return dto as UpdateProfileDto;
}
