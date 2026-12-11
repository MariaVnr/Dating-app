/**
 * Час у чатах — за годинником користувача (браузера): «сьогодні» і «вчора» мають
 * збігатися з тим, що людина бачить у себе.
 */
const WEEKDAYS = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Скільки календарних днів минуло: 0 — сьогодні, 1 — вчора. */
function daysAgo(date: Date, now: Date): number {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(now) - startOf(date)) / (24 * 60 * 60 * 1000));
}

/** «14:32». */
export function timeOf(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Рядок списку чатів: «14:32», «Вчора», «Пн» (цього тижня), «12.11» (раніше). */
export function listTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = daysAgo(d, now);
  if (days <= 0) return timeOf(iso);
  if (days === 1) return 'Вчора';
  if (days < 7) return WEEKDAYS[d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

/** Роздільник днів у чаті: «Сьогодні», «Вчора», «12.11.2026». */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = daysAgo(d, now);
  if (days <= 0) return 'Сьогодні';
  if (days === 1) return 'Вчора';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Ключ дня для групування повідомлень. */
export const dayKey = (iso: string) => new Date(iso).toDateString();
