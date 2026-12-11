import { z } from 'zod';
import { ApiError } from '../api/http';

/** Помилки форми: по одному повідомленню на поле. */
export type FieldErrors = Partial<Record<string, string>>;

/** З помилки Zod (safeParse) — перше повідомлення для кожного поля. */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const all: Record<string, string[] | undefined> = z.flattenError(error).fieldErrors;
  return firstOfEach(all);
}

/** Помилки по полях від сервера ({ message, errors: { поле: [...] } }). */
export function apiFieldErrors(error: unknown): FieldErrors {
  return error instanceof ApiError ? firstOfEach(error.fieldErrors) : {};
}

/** Загальне повідомлення про помилку для показу над кнопкою. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  // fetch кидає TypeError, коли сервер узагалі не відповідає
  return 'Сервер недоступний. Спробуйте пізніше';
}

function firstOfEach(errors: Record<string, string[] | undefined>): FieldErrors {
  const result: FieldErrors = {};
  for (const [field, messages] of Object.entries(errors)) {
    if (messages?.length) result[field] = messages[0];
  }
  return result;
}

/**
 * Текст помилки сервера для показу над кнопками: перша помилка поля
 * (напр. «Невідомий інтерес») або загальне повідомлення.
 */
export function serverErrorText(error: unknown): string {
  return Object.values(apiFieldErrors(error))[0] ?? errorMessage(error);
}
