/**
 * Машинні коди помилок. Сервер повертає їх у полі code: { message, code },
 * а клієнт за кодом вирішує, що робити (текст message може змінюватись, код — ні).
 */
export const ERROR_CODES = {
  /** Пароль правильний, але email ще не підтверджено OTP-кодом → клієнт відкриває введення коду. */
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  /** Акаунт заблоковано адміністратором. */
  ACCOUNT_BLOCKED: 'ACCOUNT_BLOCKED',
  /** Токен анульовано (вихід) → клієнт видаляє токен і веде на сторінку входу. */
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  /** Невірний email або пароль. */
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
