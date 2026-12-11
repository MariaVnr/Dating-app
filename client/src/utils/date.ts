/**
 * Дати в адмінці — за київським часом, як і в листах сервера, щоб модератор бачив
 * той самий час, що й користувач у листі про блокування.
 */
const formatter = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Складові дати рядками: { day: '05', month: '12', year: '2026', hour: '09', minute: '07' }. */
function parts(iso: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const p of formatter.formatToParts(new Date(iso))) result[p.type] = p.value;
  return result;
}

/** «26.11 14:05» — у таблиці скарг. */
export function formatDayMonthTime(iso: string): string {
  const p = parts(iso);
  return `${p.day}.${p.month} ${p.hour}:${p.minute}`;
}

/** «26.11» — у списку інших скарг. */
export function formatDayMonth(iso: string): string {
  const p = parts(iso);
  return `${p.day}.${p.month}`;
}

/** «26.11.2026». */
export function formatDate(iso: string): string {
  const p = parts(iso);
  return `${p.day}.${p.month}.${p.year}`;
}

/** «26.11.2026, 14:05». */
export function formatDateTime(iso: string): string {
  const p = parts(iso);
  return `${p.day}.${p.month}.${p.year}, ${p.hour}:${p.minute}`;
}
