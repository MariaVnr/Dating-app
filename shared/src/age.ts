/**
 * Кількість повних років на дату now: різниця років мінус 1, якщо цьогорічний день народження ще не настав.
 * Використовується в реєстрації (≥ 18), в анкеті (ProfileView.age) і в рекомендаціях (фільтр за віком).
 *
 * Береться UTC-дата: дата народження приходить як «РРРР-ММ-ДД» (Zod) або з колонки @db.Date (Prisma),
 * і в обох випадках це північ за UTC. Локальні getMonth/getDate у поясі з від'ємним зміщенням
 * дали б попередній день.
 */
export function calculateAge(birthDate: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() && now.getUTCDate() < birthDate.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}
