import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

/**
 * Socket.IO-шлюз чату (UC-10: повідомлення в реальному часі).
 * Клієнт під'єднується до /socket.io (через проксі Vite).
 * TODO (модуль чату): перевірка JWT під час підключення, кімнати за matchId, подія message:send.
 */
@WebSocketGateway({ cors: { origin: process.env.CLIENT_URL ?? 'http://localhost:5173' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    this.logger.log(`Підключено: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Відключено: ${client.id}`);
  }
}
