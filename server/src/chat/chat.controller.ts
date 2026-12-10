import { Controller } from '@nestjs/common';
import { ChatService } from './chat.service';

/** /api/chats — список чатів, історія, видалення чату (UC-09, UC-10, UC-19; FR-20…FR-23). */
@Controller('chats')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}
}
