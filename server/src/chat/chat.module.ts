import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatGateway } from './chat.gateway';

/**
 * Чат. ChatGateway експортується: через нього інші модулі (пари, блокування, видалення
 * акаунта) надсилають події в реальному часі. Сам ChatModule нічого з них не імпортує,
 * тож циклічної залежності модулів немає.
 */
@Module({
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
  exports: [ChatGateway],
})
export class ChatModule {}
