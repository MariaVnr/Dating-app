import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BlockInfo } from '@dating/shared';

interface AuthState {
  token: string | null;
  /** Акаунт заблоковано адміністратором: дані для екрана /blocked */
  blocked: BlockInfo | null;
  setToken: (token: string) => void;
  logout: () => void;
  /** Сервер відповів ACCOUNT_BLOCKED: токен більше не дійсний, запам'ятовуємо причину й строк. */
  setBlocked: (info: BlockInfo) => void;
  clearBlocked: () => void;
}

/**
 * Стан авторизації: JWT-токен і, якщо акаунт заблоковано, відомості про блокування.
 * Токен зберігається в localStorage, щоб не вилогінювало після перезавантаження;
 * blocked — лише в пам'яті: після перезавантаження /blocked без даних веде на /login.
 * Роль та інші дані користувача не дублюємо тут — їх дає GET /auth/me (useMe).
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      blocked: null,
      // Новий вхід (зокрема іншого користувача) забуває про попереднє блокування
      setToken: (token) => set({ token, blocked: null }),
      logout: () => set({ token: null }),
      setBlocked: (info) => set({ token: null, blocked: info }),
      clearBlocked: () => set({ blocked: null }),
    }),
    { name: 'auth', partialize: (state) => ({ token: state.token }) },
  ),
);
