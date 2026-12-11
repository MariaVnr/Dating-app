import { create } from 'zustand';

/** Одне сповіщення: текст і, за бажанням, кнопка-посилання («Написати» -> /chats/:id). */
export interface Toast {
  id: number;
  text: string;
  action?: { label: string; to: string };
}

interface ToastState {
  toast: Toast | null;
  show: (toast: Omit<Toast, 'id'>) => void;
  hide: () => void;
}

let nextId = 1;

/**
 * Сповіщення в кутку екрана (новий метч). Показується одне — нове замінює попереднє;
 * id потрібен, щоб таймер зникнення перезапускався і для однакового тексту.
 */
export const useToastStore = create<ToastState>()((set) => ({
  toast: null,
  show: (toast) => set({ toast: { ...toast, id: nextId++ } }),
  hide: () => set({ toast: null }),
}));
