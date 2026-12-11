import { useState, type FocusEvent } from 'react';
import type { z } from 'zod';
import { zodFieldErrors, type FieldErrors } from '../utils/form';

/**
 * Перевірка форми «на льоту» тією ж Zod-схемою, що й на сервері.
 *
 * - isValid — схема пройшла: лише тоді кнопку відправки можна натиснути (вимога ТЗ);
 * - помилку поля показуємо, коли користувач уже залишив це поле (touched),
 *   а не одразу при відкритті сторінки; після цього вона оновлюється з кожною зміною;
 * - помилки, які повернув сервер (400 з errors), показуємо до наступної зміни поля.
 */
export function useFormValidation<S extends z.ZodType>(schema: S, values: unknown) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});

  // Рахуємо при кожному рендері: форма невелика, а так результат завжди відповідає values
  const result = schema.safeParse(values);
  const errors: FieldErrors = result.success ? {} : zodFieldErrors(result.error);

  return {
    result,
    isValid: result.success,
    /** Усі помилки схеми, навіть для ще не торкнутих полів. */
    errors,

    /** Помилка для показу біля поля: від сервера або (якщо поле вже залишали) від схеми. */
    errorFor: (field: string): string | undefined =>
      serverErrors[field] ?? (touched[field] ? errors[field] : undefined),

    /** Для <form onBlur>: подія blur спливає від будь-якого поля, name каже, якого саме. */
    handleBlur: (e: FocusEvent<HTMLFormElement>) => {
      // React типізує target як саму форму, але насправді це поле, з якого пішов фокус.
      // instanceof перевіряє це під час виконання (кнопки — не поля, їх пропускаємо)
      const field: EventTarget = e.target;
      const isField =
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement ||
        field instanceof HTMLTextAreaElement;
      if (isField && field.name && !touched[field.name]) {
        setTouched({ ...touched, [field.name]: true });
      }
    },

    /** Позначити всі поля з помилками — щоб при спробі відправити показати, що не так. */
    touchAll: () =>
      setTouched({ ...touched, ...Object.fromEntries(Object.keys(errors).map((f) => [f, true])) }),

    setServerErrors,
    /** Користувач змінив поле — стара помилка сервера для нього вже неактуальна. */
    clearServerError: (field: string) => {
      if (serverErrors[field]) setServerErrors({ ...serverErrors, [field]: undefined });
    },
  };
}
