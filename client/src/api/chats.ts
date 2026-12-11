import type { ChatDetails, ChatList, ChatMessage } from '@dating/shared';
import { api, post } from './http';

/** UC-09: нові метчі, чати й кількість чатів з непрочитаними. */
export const getChats = () => api<ChatList>('/chats');

/** Історія чату: 50 останніх; before — id найстарішого вже завантаженого (сторінка старших). */
export const getChat = (matchId: string, before?: string) =>
  api<ChatDetails>(`/chats/${matchId}${before ? `?before=${before}` : ''}`);

/** UC-10: надіслати повідомлення. */
export const sendMessage = (matchId: string, text: string) =>
  post<ChatMessage>(`/chats/${matchId}/messages`, { text });

/** Позначити прочитаними повідомлення співрозмовника. */
export const markChatRead = (matchId: string) => post<{ readAt: string }>(`/chats/${matchId}/read`);

/** UC-19: видалити чат (в обох). */
export const deleteChat = (matchId: string) => api<null>(`/chats/${matchId}`, { method: 'DELETE' });
