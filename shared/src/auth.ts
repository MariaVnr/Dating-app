import { z } from 'zod';
import { GENDERS } from './enums.js';

const MIN_AGE = 18;

/** Спершу прибирає пробіли й великі літери, потім перевіряє формат email. */
const emailField = (message = 'Некоректний email') =>
  z.string().trim().toLowerCase().pipe(z.email(message));

/** Ім'я: однакове правило в реєстрації (FR-3) і в анкеті (FR-24). */
export const nameField = z.string().trim().min(2, "Ім'я надто коротке").max(50);

function ageOn(date: Date, now = new Date()): number {
  let age = now.getFullYear() - date.getFullYear();
  const beforeBirthday =
    now.getMonth() < date.getMonth() ||
    (now.getMonth() === date.getMonth() && now.getDate() < date.getDate());
  if (beforeBirthday) age--;
  return age;
}

/** FR-3: реєстрація — email, пароль і підтвердження, ім'я, дата народження, стать. */
export const registerSchema = z
  .object({
    email: emailField(),
    password: z
      .string()
      .min(8, 'Пароль має містити щонайменше 8 символів')
      .max(72, 'Пароль задовгий')
      .regex(/[A-Za-zА-Яа-яІіЇїЄєҐґ]/, 'Пароль має містити літеру')
      .regex(/\d/, 'Пароль має містити цифру'),
    confirmPassword: z.string(),
    name: nameField,
    birthDate: z.coerce
      .date('Некоректна дата')
      .refine((d) => ageOn(d) >= MIN_AGE, `Реєстрація дозволена з ${MIN_AGE} років`),
    gender: z.enum(GENDERS, 'Оберіть стать'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Паролі не збігаються',
  });
export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterDto = z.output<typeof registerSchema>;

/** FR-3: підтвердження email шестизначним OTP-кодом. */
export const verifyOtpSchema = z.object({
  email: emailField(),
  code: z.string().regex(/^\d{6}$/, 'Код складається з 6 цифр'),
});
export type VerifyOtpDto = z.infer<typeof verifyOtpSchema>;

/** FR-3: повторне надсилання OTP-коду, якщо попередній загубився або прострочився. */
export const resendOtpSchema = z.object({
  email: emailField(),
});
export type ResendOtpDto = z.infer<typeof resendOtpSchema>;

/** FR-4: вхід за email і паролем. */
export const loginSchema = z.object({
  email: emailField(),
  password: z.string().min(1, 'Введіть пароль'),
});
export type LoginDto = z.infer<typeof loginSchema>;
