import { z } from 'zod';

/**
 * Глобальні налаштування Zod: стандартні повідомлення про помилки — українською.
 * Діє і на сервері, і на клієнті, бо обидва імпортують @dating/shared.
 *
 * Пріоритет повідомлень у Zod: текст, заданий у самій схемі (наприклад, 'Некоректний email'),
 * → customError нижче → вбудована українська локаль z.locales.uk().
 */
z.config(z.locales.uk());
z.config({
  customError: (issue) => {
    if (issue.code === 'invalid_type') {
      return issue.input === undefined || issue.input === null
        ? "Обов'язкове поле"
        : 'Неправильний тип даних';
    }
    if (issue.code === 'unrecognized_keys') return 'Зайві поля в запиті';
    return undefined; // решту бере українська локаль
  },
});
