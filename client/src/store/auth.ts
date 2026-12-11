import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  token: string | null;
  setToken: (token: string) => void;
  logout: () => void;
}

/**
 * Стан авторизації: лише JWT-токен. Зберігається в localStorage, щоб не вилогінювало після
 * перезавантаження. Роль та інші дані користувача не дублюємо тут — їх дає GET /auth/me (useMe).
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      setToken: (token) => set({ token }),
      logout: () => set({ token: null }),
    }),
    { name: 'auth', partialize: (state) => ({ token: state.token }) },
  ),
);
