import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Role } from '@dating/shared';

interface AuthState {
  token: string | null;
  role: Role | null;
  login: (token: string, role: Role) => void;
  logout: () => void;
}

/** Стан авторизації; зберігається в localStorage, щоб не вилогінювало після перезавантаження. */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      role: null,
      login: (token, role) => set({ token, role }),
      logout: () => set({ token: null, role: null }),
    }),
    { name: 'auth' },
  ),
);
