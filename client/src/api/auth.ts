import type {
  Gender,
  LoginDto,
  RegisterInput,
  ResendOtpDto,
  Role,
  VerifyOtpDto,
} from '@dating/shared';
import { api, post } from './http';

/** Відповідь з токеном доступу (verify-otp, login). */
export interface TokenResponse {
  accessToken: string;
}

/** Дані поточного користувача з GET /auth/me. Дати в JSON приходять рядками. */
export interface Me {
  id: string;
  email: string;
  name: string;
  birthDate: string;
  gender: Gender;
  role: Role;
  status: 'PENDING' | 'ACTIVE' | 'BLOCKED';
  /** false — анкету ще не створено, треба відкрити її створення (UC-15). */
  hasProfile: boolean;
}

/** UC-01: реєстрація -> 201 { email }; на пошту надходить OTP-код. */
export const register = (dto: RegisterInput) => post<{ email: string }>('/auth/register', dto);

/** UC-01: підтвердження email кодом -> { accessToken }. */
export const verifyOtp = (dto: VerifyOtpDto) => post<TokenResponse>('/auth/verify-otp', dto);

/** UC-01: повторне надсилання коду (не частіше, ніж раз на 60 с, інакше 429). */
export const resendOtp = (dto: ResendOtpDto) => post<{ email: string }>('/auth/resend-otp', dto);

/** UC-02: вхід -> { accessToken }. */
export const login = (dto: LoginDto) => post<TokenResponse>('/auth/login', dto);

/** UC-13: вихід -> 204; сервер анулює всі токени користувача. */
export const logout = () => post<null>('/auth/logout');

/** Дані поточного користувача (роль, ім'я, чи є анкета). */
export const getMe = () => api<Me>('/auth/me');
