import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import type { ChatDetails, ChatMessage } from '@dating/shared';
import { deleteChat, getChat, getChats, markChatRead, sendMessage } from '../api/chats';
import { ApiError } from '../api/http';

/**
 * Ключі кешу: ['chats'] — список, ['chats', matchId] — історія одного чату.
 * Список інвалідуємо з exact: true: інакше разом з ним перечитались би й усі відкриті чати
 * (а з ними — сторінки старих повідомлень, які людина вже догрузила).
 */
export const CHATS_KEY = ['chats'];
export const chatKey = (matchId: string) => [...CHATS_KEY, matchId];

type ChatPages = InfiniteData<ChatDetails, string | undefined>;

export const useChats = () => useQuery({ queryKey: CHATS_KEY, queryFn: getChats });

/** Оновити лише список (лічильники, останні повідомлення). */
export const invalidateChatList = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: CHATS_KEY, exact: true });

/**
 * Історія чату сторінками по 50. Сторінка 0 — найновіші; наступна сторінка — старші,
 * її курсор — id найстарішого повідомлення попередньої («Завантажити попередні»).
 */
export const useChat = (matchId: string) =>
  useInfiniteQuery({
    queryKey: chatKey(matchId),
    queryFn: ({ pageParam }) => getChat(matchId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
    retry: (count, error) => !(error instanceof ApiError) && count < 1, // 404 не повторюємо
  });

export function appendMessage(queryClient: QueryClient, message: ChatMessage) {
  queryClient.setQueryData<ChatPages>(chatKey(message.matchId), (data) => {
    if (!data) return data;
    if (data.pages.some((p) => p.messages.some((m) => m.id === message.id))) return data;
    const [newest, ...older] = data.pages;
    return { ...data, pages: [{ ...newest, messages: [...newest.messages, message] }, ...older] };
  });
}

export function useSendMessage(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => sendMessage(matchId, text),
    onSuccess: (message) => {
      appendMessage(queryClient, message);
      return invalidateChatList(queryClient);
    },
    // 404: чат тим часом видалили — перечитуємо, і сторінка покаже «Чат більше недоступний»
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) {
        return queryClient.invalidateQueries({ queryKey: chatKey(matchId) });
      }
    },
  });
}

/**
 * Прочитати чат. Вхідним повідомленням у кеші ставимо readAt одразу: інакше сторінка
 * вважала б їх непрочитаними й надсилала запит знову. Список перечитуємо (бейджі).
 */
export function useMarkRead(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markChatRead(matchId),
    onSuccess: ({ readAt }) => {
      queryClient.setQueryData<ChatPages>(chatKey(matchId), (data) => {
        if (!data) return data;
        const partnerId = data.pages[0].partner.userId;
        return {
          ...data,
          pages: data.pages.map((p) => ({
            ...p,
            messages: p.messages.map((m) =>
              m.senderId === partnerId && !m.readAt ? { ...m, readAt } : m,
            ),
          })),
        };
      });
      return invalidateChatList(queryClient);
    },
  });
}

/**
 * Видалити чат. Історію з кешу не прибираємо: відкритий чат ще на екрані, і без даних він
 * одразу перечитався б з сервера (404). Сторінка сама переходить на /chats.
 */
export function useDeleteChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteChat,
    onSuccess: () => invalidateChatList(queryClient),
  });
}
