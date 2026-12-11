import { z } from 'zod';

type Duration = `${number}${'s' | 'm' | 'h' | 'd'}`;

/** Змінні оточення з server/.env. Приклад значень — у server/.env.example. */
export const envSchema = z.object({
  PORT: z.coerce.number().int().default(3000),
  CLIENT_URL: z.url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET має бути не коротшим за 32 символи'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'Формат: 15m, 12h, 7d')
    .default('7d')
    .transform((v) => v as Duration),
  OTP_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().nonnegative().default(60),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_FROM: z.string().default('Сайт знайомств <no-reply@dating.local>'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_PHOTO_MB: z.coerce.number().positive().default(5),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Помилки в server/.env:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
