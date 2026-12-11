import { HttpException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SOCKET_EVENTS, typingEventSchema } from '@dating/shared';
import { authenticateToken } from '../common/authenticate-token';
import { PrismaService } from '../prisma/prisma.service';
import { activeChatWhere, partnerIdOf } from './chat-queries';

/** Кімната з усіма вкладками одного користувача: подія в неї дійде в кожну. */
const userRoom = (userId: string) => `user:${userId}`;

/** Що шлюз зберігає в socket.data після успішного підключення. */
interface SocketData {
  userId?: string;
}

/**
 * Socket.IO-шлюз чату (UC-10: повідомлення в реальному часі).
 * Клієнт під'єднується до /socket.io (через проксі Vite) з токеном у handshake.auth.token.
 * Шлюз лише доставляє події: повідомлення зберігає ChatService через REST, а потім
 * викликає emitToUser. Так у повідомлень одна перевірка й одна точка запису.
 */
@WebSocketGateway({ cors: { origin: process.env.CLIENT_URL ?? 'http://localhost:5173' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  /** Присутність: скільки відкритих з'єднань (вкладок) у кожного користувача. */
  private readonly connections = new Map<string, number>();

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    const token: unknown = client.handshake.auth?.token;
    let userId: string;
    try {
      if (typeof token !== 'string' || !token) {
        return this.reject(client, 'Потрібна авторизація');
      }
      const user = await authenticateToken(this.jwt, this.prisma, token);
      if (user.role !== 'USER') return this.reject(client, 'Чат доступний лише користувачам');
      userId = user.sub;
    } catch (error) {
      // 401/403 з authenticateToken: передаємо клієнту той самий текст і код, що й у REST
      if (error instanceof HttpException) {
        const response = error.getResponse();
        const code = typeof response === 'object' && 'code' in response ? response.code : undefined;
        return this.reject(client, error.message, code);
      }
      this.logger.warn(`Помилка перевірки сокета: ${String(error)}`);
      return this.reject(client, 'Не вдалося підключитися');
    }

    // Поки ми ходили в БД, клієнт міг уже відключитись — тоді не рахуємо його присутнім
    if (!client.connected) return;

    (client.data as SocketData).userId = userId;
    await client.join(userRoom(userId));

    const count = (this.connections.get(userId) ?? 0) + 1;
    this.connections.set(userId, count);
    if (count === 1) await this.broadcastPresence(userId, true); // перша вкладка — з'явився
  }

  async handleDisconnect(client: Socket) {
    const { userId } = client.data as SocketData;
    if (!userId) return; // не пройшов перевірку — не рахувався

    const count = (this.connections.get(userId) ?? 1) - 1;
    if (count > 0) {
      this.connections.set(userId, count);
      return;
    }
    this.connections.delete(userId);
    await this.broadcastPresence(userId, false); // закрито останню вкладку — вийшов
  }

  @SubscribeMessage(SOCKET_EVENTS.TYPING)
  async handleTyping(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const { userId } = client.data as SocketData;
    const parsed = typingEventSchema.safeParse(body);
    if (!userId || !parsed.success) return;

    const { matchId } = parsed.data;
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, ...activeChatWhere(userId) },
      select: { userAId: true, userBId: true },
    });
    if (!match) return;
    this.emitToUser(partnerIdOf(match, userId), SOCKET_EVENTS.TYPING, { matchId });
  }

  isOnline(userId: string): boolean {
    return this.connections.has(userId);
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    try {
      this.server.to(userRoom(userId)).emit(event, data);
    } catch (error) {
      this.logger.warn(`Не вдалося надіслати ${event} користувачу ${userId}: ${String(error)}`);
    }
  }

  /** Розірвати всі з'єднання користувача (блокування, видалення акаунта). */
  disconnectUser(userId: string): void {
    try {
      this.server.in(userRoom(userId)).disconnectSockets(true);
    } catch (error) {
      this.logger.warn(`Не вдалося відключити користувача ${userId}: ${String(error)}`);
    }
  }

  /**
   * Людину заблоковано або акаунт видалено: розриваємо її з'єднання, а партнерам кажемо,
   * що чат зник ('chat:deleted' для кожної її пари), щоб він пропав зі списку без оновлення.
   */
  userRemoved(userId: string, matches: { id: string; userAId: string; userBId: string }[]) {
    this.disconnectUser(userId);
    for (const m of matches) {
      this.emitToUser(partnerIdOf(m, userId), SOCKET_EVENTS.CHAT_DELETED, { matchId: m.id });
    }
  }

  private reject(client: Socket, message: string, code?: unknown) {
    client.emit('auth:error', { message, code });
    client.disconnect(true);
  }

  /** 'presence' — усім, з ким у людини є активна пара (вони бачать її статус у чатах). */
  private async broadcastPresence(userId: string, online: boolean) {
    try {
      const matches = await this.prisma.match.findMany({
        where: activeChatWhere(userId),
        select: { userAId: true, userBId: true },
      });
      if (matches.length === 0) return;
      const rooms = matches.map((m) => userRoom(partnerIdOf(m, userId)));
      this.server.to(rooms).emit(SOCKET_EVENTS.PRESENCE, { userId, online });
    } catch (error) {
      this.logger.warn(`Не вдалося розіслати присутність ${userId}: ${String(error)}`);
    }
  }
}
