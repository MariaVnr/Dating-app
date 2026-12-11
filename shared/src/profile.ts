import { z } from 'zod';
import { nameField } from './auth.js';
import { CITY_NAMES } from './cities.js';
import { DATING_GOALS, GENDERS, type DatingGoal, type Gender } from './enums.js';

export const BIO_MAX = 500;
export const INTERESTS_MIN = 3;
export const INTERESTS_MAX = 15;
export const PARTNER_AGE_MIN = 18;
export const PARTNER_AGE_MAX = 99;
/** FR-24: у профілі від 1 до 6 фото. */
export const PHOTOS_MAX = 6;
/**
 * Сервер перевіряє сам (сигнатура файлу, MAX_PHOTO_MB з .env; за замовчуванням теж 5).
 */
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png'];
export const PHOTO_MAX_MB = 5;

/** Вік партнера 18–99 — спільне правило для анкети і налаштувань рекомендацій. */
export const partnerAgeField = z
  .number('Вкажіть вік числом')
  .int('Вік має бути цілим числом')
  .min(PARTNER_AGE_MIN, `Вік не може бути меншим за ${PARTNER_AGE_MIN}`)
  .max(PARTNER_AGE_MAX, `Вік не може бути більшим за ${PARTNER_AGE_MAX}`);

/**
 * Поля анкети без перевірки «ageMin ≤ ageMax». Окремо, бо з об'єкта після .refine
 * у Zod уже не можна зробити .partial() — а він потрібен для схеми редагування.
 * Дата народження і стать — з реєстрації, у анкеті їх немає. Фото — окремими запитами.
 */
const profileFields = z.object({
  name: nameField,
  city: z.enum(CITY_NAMES, 'Оберіть місто зі списку'),
  bio: z.string().trim().max(BIO_MAX, `Не більше ${BIO_MAX} символів`), // порожній рядок дозволено
  goal: z.enum(DATING_GOALS, 'Оберіть ціль знайомства'),
  interestIds: z
    .array(z.number().int().positive())
    .min(INTERESTS_MIN, `Оберіть щонайменше ${INTERESTS_MIN} інтереси`)
    .max(INTERESTS_MAX, `Можна обрати не більше ${INTERESTS_MAX} інтересів`)
    // Set прибирає повтори: якщо розмір зменшився — у масиві були однакові id
    .refine((ids) => new Set(ids).size === ids.length, 'Інтереси не повинні повторюватись'),
  preferredGender: z.enum(GENDERS, 'Оберіть стать партнера').nullable(), // null — «усі»
  ageMin: partnerAgeField,
  ageMax: partnerAgeField,
});

/** Текст експортуємо: сервер повторює цю перевірку, коли в PATCH прийшла лише одна межа. */
export const AGE_RANGE_MESSAGE = 'Мінімальний вік не може бути більшим за максимальний';

const AGE_RANGE_ERROR = {
  path: ['ageMax'], // помилку показуємо біля поля «до»
  message: AGE_RANGE_MESSAGE,
};

/**
 * Частина 1 форми створення анкети (ім'я, місто, «про себе») — ті самі правила полів,
 * щоб кнопка «Далі» вмикалась лише тоді, коли ці поля пройдуть і повну схему.
 */
export const profileBasicsSchema = profileFields.pick({ name: true, city: true, bio: true });

/** UC-15 / FR-24: створення анкети — усі поля обов'язкові. */
export const createProfileSchema = profileFields.refine(
  (v) => v.ageMin <= v.ageMax,
  AGE_RANGE_ERROR,
);
export type CreateProfileInput = z.input<typeof createProfileSchema>;
export type CreateProfileDto = z.output<typeof createProfileSchema>;

/**
 * UC-04 / FR-6: редагування — передаються лише змінені поля.
 * Діапазон тут перевіряємо, тільки якщо прийшли обидві межі; якщо одна —
 * її порівнює з другою, збереженою в БД, сервіс.
 */
export const updateProfileSchema = profileFields
  .partial()
  .refine(
    (v) => v.ageMin === undefined || v.ageMax === undefined || v.ageMin <= v.ageMax,
    AGE_RANGE_ERROR,
  );
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type UpdateProfileDto = z.output<typeof updateProfileSchema>;

/** Інтерес зі словника (GET /api/interests). */
export interface InterestView {
  id: number;
  name: string;
  category: string;
}

export interface PhotoView {
  id: string;
  url: string; // /uploads/<файл>
  position: number;
}

/** Анкета у відповіді сервера (GET/POST/PATCH /api/profiles/me). */
export interface ProfileView {
  // з User (реєстрація); у анкеті змінюється лише ім'я
  name: string;
  email: string;
  birthDate: string; // «РРРР-ММ-ДД»
  age: number; // повних років, рахує сервер (calculateAge)
  gender: Gender;
  // з Profile
  city: string;
  bio: string;
  goal: DatingGoal;
  preferredGender: Gender | null; // null — «усі»
  ageMin: number;
  ageMax: number;
  maxDistanceKm: number;
  interests: InterestView[]; // за категорією, потім за назвою
  photos: PhotoView[]; // за position, перше — головне
}
