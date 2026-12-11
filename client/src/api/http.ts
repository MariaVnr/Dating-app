import { ERROR_CODES, type BlockInfo, type ErrorCode } from '@dating/shared';
import { useAuthStore } from '../store/auth';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: ErrorCode | undefined = undefined,
    public readonly fieldErrors: Record<string, string[] | undefined> = {},
    /** Додаткові дані помилки; для ACCOUNT_BLOCKED — відомості про блокування (BlockInfo). */
    public readonly details: unknown = undefined,
  ) {
    super(message);
  }
}

const PUBLIC_PATHS = ['/auth/login', '/auth/register', '/auth/verify-otp', '/auth/resend-otp'];

/** Обгортка над fetch: префікс /api, JSON, JWT-токен, єдина обробка помилок. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token;
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`/api${path}`, { ...init, headers });
  const data = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    // 401 на захищеному запиті = токен недійсний (вийшли на іншому пристрої, прострочився тощо)
    if (res.status === 401 && !PUBLIC_PATHS.includes(path)) useAuthStore.getState().logout();
    // Акаунт заблокували (навіть посеред роботи): будь-який запит отримає 403 ACCOUNT_BLOCKED,
    // і RequireAuth переведе на екран блокування
    if (res.status === 403 && data?.code === ERROR_CODES.ACCOUNT_BLOCKED && data.blocked) {
      useAuthStore.getState().setBlocked(data.blocked as BlockInfo);
    }
    const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
    throw new ApiError(
      res.status,
      message ?? `Помилка ${res.status}`,
      data?.code,
      data?.errors,
      data?.blocked,
    );
  }
  return data as T;
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
