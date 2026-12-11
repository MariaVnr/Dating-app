import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import {
  ERROR_CODES,
  SOCKET_EVENTS,
  type ChatDeletedEvent,
  type ChatMessage,
  type MatchNewEvent,
  type MessageReadEvent,
} from '@dating/shared';
import { getMe } from '../api/auth';
import { appendMessage, CHATS_KEY, chatKey, invalidateChatList } from '../hooks/chats';
import { useAuthStore } from '../store/auth';
import { useToastStore } from '../store/toast';

/**
 * Один сокет на всю вкладку. Адреса не вказана — той самий сервер, що й сторінка:
 * Vite проксіює /socket.io на NestJS. autoConnect: false — підключаємо лише з токеном.
 */
export const socket = io({ auth: { token: null }, autoConnect: false });

/**
 * Підключення до реального часу (UC-10, FR-14). Викликається в AppLayout: сокет живе,
 * поки людина в особистому кабінеті, і закривається при виході чи блокуванні (токен = null).
 * Обробники подій лише оновлюють кеш TanStack Query — сторінки самі перемалюються.
 */
export function useRealtime() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token) return;

    const onMessage = (message: ChatMessage) => {
      appendMessage(queryClient, message);
      void invalidateChatList(queryClient); // останнє повідомлення, лічильники
    };
    const onRead = ({ matchId }: MessageReadEvent) =>
      void queryClient.invalidateQueries({ queryKey: chatKey(matchId) });
    // Чат видалено (або співрозмовника заблоковано): відкритий чат отримає 404
    const onDeleted = ({ matchId }: ChatDeletedEvent) => {
      void invalidateChatList(queryClient);
      void queryClient.invalidateQueries({ queryKey: chatKey(matchId) });
    };
    // Хтось з'явився чи зник з мережі: «онлайн» є і в списку, і в шапці чату
    const onPresence = () => void queryClient.invalidateQueries({ queryKey: CHATS_KEY });
    const onMatch = ({ matchId, partner, byMe }: MatchNewEvent) => {
      void invalidateChatList(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['interactions'] }); // отримані лайки
      // Пару створив мій лайк - я вже бачу вікно «Це метч!», друге сповіщення зайве
      if (byMe) return;
      useToastStore.getState().show({
        text: `Новий метч: ${partner.name}`,
        action: { label: 'Написати', to: `/chats/${matchId}` },
      });
    };
    const onAuthError = ({ code }: { message: string; code?: string }) => {
      // Подробиць блокування сокет не передає — їх дасть будь-який REST-запит:
      // http.ts отримає 403 ACCOUNT_BLOCKED і сам викличе setBlocked
      if (code === ERROR_CODES.ACCOUNT_BLOCKED) void getMe().catch(() => undefined);
      else useAuthStore.getState().logout();
    };
    const onDisconnect = (reason: string) => {
      if (reason === 'io server disconnect') void getMe().catch(() => undefined);
    };
    const onReconnect = () => void queryClient.invalidateQueries({ queryKey: CHATS_KEY });

    socket.on(SOCKET_EVENTS.MESSAGE_NEW, onMessage);
    socket.on(SOCKET_EVENTS.MESSAGE_READ, onRead);
    socket.on(SOCKET_EVENTS.CHAT_DELETED, onDeleted);
    socket.on(SOCKET_EVENTS.PRESENCE, onPresence);
    socket.on(SOCKET_EVENTS.MATCH_NEW, onMatch);
    socket.on('auth:error', onAuthError);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect', onReconnect);

    socket.auth = { token };
    socket.connect();

    return () => {
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, onMessage);
      socket.off(SOCKET_EVENTS.MESSAGE_READ, onRead);
      socket.off(SOCKET_EVENTS.CHAT_DELETED, onDeleted);
      socket.off(SOCKET_EVENTS.PRESENCE, onPresence);
      socket.off(SOCKET_EVENTS.MATCH_NEW, onMatch);
      socket.off('auth:error', onAuthError);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect', onReconnect);
      socket.disconnect();
    };
  }, [token, queryClient]);
}
