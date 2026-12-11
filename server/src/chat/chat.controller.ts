import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { sendMessageSchema, type SendMessageDto } from '@dating/shared';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ForbiddenMessage, Roles } from '../common/decorators/roles.decorator';
import { uuidPipe } from '../common/pipes/uuid.pipe';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ChatService } from './chat.service';

const INVALID_CHAT = 'Некоректний ідентифікатор чату';
const INVALID_MESSAGE = 'Некоректний ідентифікатор повідомлення';

/** /api/chats — список чатів, історія, повідомлення, видалення чату (UC-09, UC-10, UC-19; FR-20…FR-23). */
@Controller('chats')
@Roles('USER')
@ForbiddenMessage('Чати доступні лише користувачам')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  /** UC-09: GET /api/chats -> ChatList (нові метчі, чати, кількість непрочитаних чатів). */
  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.chatService.list(user.sub);
  }

  /** GET /api/chats/:matchId?before=<id> -> ChatDetails (50 повідомлень, hasMore). */
  @Get(':matchId')
  details(
    @CurrentUser() user: JwtPayload,
    @Param('matchId', uuidPipe(INVALID_CHAT)) matchId: string,
    @Query('before', uuidPipe(INVALID_MESSAGE, true)) before?: string,
  ) {
    return this.chatService.details(user.sub, matchId, before);
  }

  /** UC-10: POST /api/chats/:matchId/messages { text } -> 201 ChatMessage. */
  @Post(':matchId/messages')
  send(
    @CurrentUser() user: JwtPayload,
    @Param('matchId', uuidPipe(INVALID_CHAT)) matchId: string,
    @Body(new ZodValidationPipe(sendMessageSchema)) dto: SendMessageDto,
  ) {
    return this.chatService.send(user.sub, matchId, dto);
  }

  /** POST /api/chats/:matchId/read -> 200 { readAt }: нічого не створюється, тому не 201. */
  @Post(':matchId/read')
  @HttpCode(HttpStatus.OK)
  read(@CurrentUser() user: JwtPayload, @Param('matchId', uuidPipe(INVALID_CHAT)) matchId: string) {
    return this.chatService.markRead(user.sub, matchId);
  }

  /** UC-19: DELETE /api/chats/:matchId -> 204. */
  @Delete(':matchId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('matchId', uuidPipe(INVALID_CHAT)) matchId: string,
  ) {
    return this.chatService.remove(user.sub, matchId);
  }
}
