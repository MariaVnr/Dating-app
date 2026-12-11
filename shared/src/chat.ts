import { z } from 'zod';

/** Найбільша довжина одного повідомлення (FR-21). */
export const MESSAGE_MAX = 1000;

/** POST /api/chats/:matchId/messages — нове повідомлення (UC-10). */
export const sendMessageSchema = z.object({
  text: z
    .string('Повідомлення має бути текстом')
    .trim() // самі пробіли -> порожній рядок -> «Повідомлення порожнє»
    .min(1, 'Повідомлення порожнє')
    .max(MESSAGE_MAX, `Не більше ${MESSAGE_MAX} символів`),
});
export type SendMessageDto = z.infer<typeof sendMessageSchema>;

/** Співрозмовник у списку чатів і в шапці чату. */
export interface ChatPartner {
  userId: string;
  name: string;
  age: number;
  photoUrl: string | null;
  /** Зараз на сайті: має хоча б одне сокет-з'єднання. */
  online: boolean;
}

/** Одне повідомлення. Дати — рядки ISO, як і всюди в JSON. */
export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  text: string;
  createdAt: string;
  /** Коли співрозмовник прочитав; null — ще не прочитано (одна галочка). */
  readAt: string | null;
}

/** Рядок у списку чатів (макет 10). */
export interface ChatListItem {
  matchId: string;
  partner: ChatPartner;
  matchedAt: string;
  lastMessage: ChatMessage | null;
  /** Скільки повідомлень співрозмовника я ще не прочитав(-ла). */
  unread: number;
}

/** GET /api/chats */
export interface ChatList {
  /** Пари без жодного повідомлення, новіші перші («Нові метчі»). */
  newMatches: ChatListItem[];
  /** Чати з повідомленнями, за часом останнього повідомлення — новіші перші. */
  chats: ChatListItem[];
  /** Скільки чатів мають непрочитані повідомлення — для бейджа в меню. */
  unreadChats: number;
}

/** GET /api/chats/:matchId — шапка чату й сторінка історії (макет 11). */
export interface ChatDetails {
  matchId: string;
  partner: ChatPartner;
  matchedAt: string;
  /** Від старих до нових. */
  messages: ChatMessage[];
  /** Чи є ще старші повідомлення (для «Показати раніші»). */
  hasMore: boolean;
}

/** Події Socket.IO — однакові назви на сервері й клієнті. */
export const SOCKET_EVENTS = {
  /** Нове повідомлення: ChatMessage. */
  MESSAGE_NEW: 'message:new',
  /** Співрозмовник прочитав мої повідомлення: { matchId, readAt }. */
  MESSAGE_READ: 'message:read',
  /** Нова пара: { matchId, partner }. */
  MATCH_NEW: 'match:new',
  /** Чат видалено (або співрозмовника заблоковано чи видалено): { matchId }. */
  CHAT_DELETED: 'chat:deleted',
  /** Співрозмовник друкує: клієнт -> сервер і сервер -> співрозмовнику { matchId }. */
  TYPING: 'typing',
  /** Користувач з'явився або зник з мережі: { userId, online }. */
  PRESENCE: 'presence',
} as const;

/** Подія 'typing' від клієнта: сервер перевіряє її цією схемою, невалідну ігнорує. */
export const typingEventSchema = z.object({ matchId: z.uuid() });

export interface MessageReadEvent {
  matchId: string;
  readAt: string;
}
export interface MatchNewEvent {
  matchId: string;
  partner: ChatPartner;
  byMe: boolean;
}
export interface ChatDeletedEvent {
  matchId: string;
}
export interface TypingEvent {
  matchId: string;
}
export interface PresenceEvent {
  userId: string;
  online: boolean;
}
