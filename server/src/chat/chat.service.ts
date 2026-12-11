import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SOCKET_EVENTS,
  type ChatDetails,
  type ChatList,
  type ChatListItem,
  type ChatMessage,
  type SendMessageDto,
} from '@dating/shared';
import { FileStorageService } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChatGateway } from './chat.gateway';
import {
  activeChatWhere,
  CHAT_NOT_FOUND,
  lockMatch,
  PARTNER_SELECT,
  partnerIdOf,
  toChatMessage,
  toChatPartner,
  type PartnerRow,
} from './chat-queries';

export const MESSAGES_PAGE = 50;

type Db = PrismaService | Prisma.TransactionClient;

const CHAT_SELECT = {
  id: true,
  createdAt: true,
  userAId: true,
  userBId: true,
  userA: { select: PARTNER_SELECT },
  userB: { select: PARTNER_SELECT },
} satisfies Prisma.MatchSelect;

type ChatRow = Prisma.MatchGetPayload<{ select: typeof CHAT_SELECT }>;

/** Список чатів, історія, надсилання, прочитання, видалення (UC-09, UC-10, UC-19; FR-20…FR-23). */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
    private readonly gateway: ChatGateway,
  ) {}

  /** GET /chats: «Нові метчі» (без повідомлень) і чати (з повідомленнями). */
  async list(userId: string): Promise<ChatList> {
    const matches = await this.prisma.match.findMany({
      where: activeChatWhere(userId),
      select: {
        ...CHAT_SELECT,
        messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    });

    // Непрочитані — одним запитом для всіх чатів: повідомлення співрозмовника без readAt
    const unreadRows = await this.prisma.message.groupBy({
      by: ['matchId'],
      where: {
        matchId: { in: matches.map((m) => m.id) },
        senderId: { not: userId },
        readAt: null,
      },
      _count: { _all: true },
    });
    const unread = new Map(unreadRows.map((r) => [r.matchId, r._count._all]));

    const newMatches: ChatListItem[] = [];
    const chats: ChatListItem[] = [];
    for (const m of matches) {
      const last = m.messages[0];
      const item: ChatListItem = {
        matchId: m.id,
        partner: this.partner(m, userId),
        matchedAt: m.createdAt.toISOString(),
        lastMessage: last ? toChatMessage(last) : null,
        unread: unread.get(m.id) ?? 0,
      };
      (last ? chats : newMatches).push(item);
    }

    // Рядки ISO однакового формату можна порівнювати як текст: новіші перші
    newMatches.sort((a, b) => b.matchedAt.localeCompare(a.matchedAt));
    chats.sort((a, b) => b.lastMessage!.createdAt.localeCompare(a.lastMessage!.createdAt));
    return { newMatches, chats, unreadChats: chats.filter((c) => c.unread > 0).length };
  }

  /**
   * GET /chats/:matchId?before=<id>: останні 50 повідомлень (з before — 50 старших за нього).
   * Беремо на одне більше: якщо прийшло 51, то старші ще є (hasMore).
   */
  async details(userId: string, matchId: string, before?: string): Promise<ChatDetails> {
    const chat = await this.findChat(this.prisma, userId, matchId);

    const where: Prisma.MessageWhereInput = { matchId };
    if (before) {
      const cursor = await this.prisma.message.findFirst({
        where: { id: before, matchId },
        select: { id: true, createdAt: true },
      });
      if (!cursor) throw new NotFoundException('Повідомлення не знайдено');
      // Старші за курсор; за однакового часу порядок задає id (як і в orderBy нижче)
      where.OR = [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ];
    }

    const rows = await this.prisma.message.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGES_PAGE + 1,
    });
    const hasMore = rows.length > MESSAGES_PAGE;
    return {
      matchId: chat.id,
      partner: this.partner(chat, userId),
      matchedAt: chat.createdAt.toISOString(),
      messages: rows.slice(0, MESSAGES_PAGE).reverse().map(toChatMessage), // від старих до нових
      hasMore,
    };
  }

  /**
   * POST /chats/:matchId/messages (UC-10). Рядок Match блокується, і лише після цього
   * перевіряється deletedAt: якщо чат саме видаляють, ми дочекаємось і отримаємо 404,
   * а не збережемо повідомлення у вже видалений чат.
   */
  async send(userId: string, matchId: string, dto: SendMessageDto): Promise<ChatMessage> {
    const { message, partnerId } = await this.prisma.$transaction(async (tx) => {
      await lockMatch(tx, matchId);
      const chat = await this.findChat(tx, userId, matchId);
      const now = new Date();
      const created = await tx.message.create({
        data: { matchId, senderId: userId, text: dto.text },
      });
      // Написав повідомлення — був активний (R у формулі рекомендацій)
      await tx.user.update({ where: { id: userId }, data: { lastActiveAt: now } });
      return { message: toChatMessage(created), partnerId: partnerIdOf(chat, userId) };
    });

    // Собі теж: друга вкладка того ж користувача покаже повідомлення без перезавантаження
    this.gateway.emitToUser(partnerId, SOCKET_EVENTS.MESSAGE_NEW, message);
    this.gateway.emitToUser(userId, SOCKET_EVENTS.MESSAGE_NEW, message);
    return message;
  }

  /** POST /chats/:matchId/read: позначити прочитаними повідомлення співрозмовника. */
  async markRead(userId: string, matchId: string): Promise<{ readAt: string }> {
    const chat = await this.findChat(this.prisma, userId, matchId);
    const partnerId = partnerIdOf(chat, userId);
    const readAt = new Date();
    const { count } = await this.prisma.message.updateMany({
      where: { matchId, senderId: partnerId, readAt: null },
      data: { readAt },
    });
    const result = { readAt: readAt.toISOString() };
    // Співрозмовник побачить ✓✓ під своїми повідомленнями; нічого не змінилось — не турбуємо
    if (count > 0) {
      this.gateway.emitToUser(partnerId, SOCKET_EVENTS.MESSAGE_READ, { matchId, ...result });
    }
    return result;
  }

  /**
   * DELETE /chats/:matchId (UC-19): deletedAt = now. Повідомлення лишаються в БД, але
   * чат більше ніде не показується; повторне видалення — 404, як і для чужого чату.
   */
  async remove(userId: string, matchId: string): Promise<void> {
    const partnerId = await this.prisma.$transaction(async (tx) => {
      await lockMatch(tx, matchId);
      const chat = await this.findChat(tx, userId, matchId);
      await tx.match.update({ where: { id: matchId }, data: { deletedAt: new Date() } });
      return partnerIdOf(chat, userId);
    });
    for (const id of [partnerId, userId]) {
      this.gateway.emitToUser(id, SOCKET_EVENTS.CHAT_DELETED, { matchId });
    }
  }

  /** Мій активний чат або 404 «Чат не знайдено». */
  private async findChat(db: Db, userId: string, matchId: string): Promise<ChatRow> {
    const chat = await db.match.findFirst({
      where: { id: matchId, ...activeChatWhere(userId) },
      select: CHAT_SELECT,
    });
    if (!chat) throw new NotFoundException(CHAT_NOT_FOUND);
    return chat;
  }

  private partner(chat: ChatRow, userId: string) {
    const row: PartnerRow = chat.userAId === userId ? chat.userB : chat.userA;
    return toChatPartner(row, (f) => this.files.url(f), this.gateway.isOnline(row.id));
  }
}
