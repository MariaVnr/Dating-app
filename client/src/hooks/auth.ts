import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, logout as logoutRequest } from '../api/auth';
import { ApiError } from '../api/http';
import { useAuthStore } from '../store/auth';

/** Ключ кешу TanStack Query для даних поточного користувача. */
export const ME_KEY = ['me'];

/** Дані поточного користувача з GET /auth/me. Запит іде лише тоді, коли є токен. */
export function useMe() {
  const token = useAuthStore((s) => s.token);
  return useQuery({
    queryKey: ME_KEY,
    queryFn: getMe,
    enabled: token !== null,
    // Помилку від сервера (401, 403) повторювати немає сенсу; мережеву — спробуємо ще раз
    retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 1,
  });
}

/** Початок сесії після verify-otp або login: зберегти токен і забути дані попереднього користувача. */
export function useStartSession() {
  const queryClient = useQueryClient();
  return (token: string) => {
    // Прибираємо старий кеш ['me'], щоб на мить не показати роль/ім'я того, хто входив раніше
    queryClient.removeQueries({ queryKey: ME_KEY });
    useAuthStore.getState().setToken(token);
  };
}

/**
 * Локальний вихід без запиту до сервера: прибрати токен і кеш
 */
export function useLocalLogout() {
  const queryClient = useQueryClient();
  return () => {
    useAuthStore.getState().logout();
    queryClient.clear(); // кеш містить дані цього користувача — очищаємо повністю
  };
}

/** UC-13: вихід. Навіть якщо сервер недоступний, локально вихід відбувається завжди. */
export function useLogout() {
  const localLogout = useLocalLogout();
  return async () => {
    try {
      await logoutRequest();
    } catch {
      // Сервер не відповів — токен однаково видаляємо, користувач має вийти
    }
    localLogout();
  };
}
