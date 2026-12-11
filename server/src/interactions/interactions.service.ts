import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CreateInteractionDto, InteractionResult } from '@dating/shared';
import { lockUser } from '../common/lock-user';
import { FileStorageService } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { NO_PROFILE } from '../recommendations/recommendations.service';

export const ALREADY_RATED = 'Ви вже оцінили цю анкету';

/** лайки, пропуски, створення матчу (UC-07, UC-14; FR-12, FR-14, FR-15). */
@Injectable()
export class InteractionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
  ) {}

  /**
   * UC-07: лайк або пропуск анкети. Взаємний лайк одразу створює пару (Match).
   *
   * Чому блокуються ОБИДВА рядки User. Якщо А і Б лайкнуть одне одного одночасно без блокування,
   * кожна транзакція не бачить ще не збереженого лайку іншої — і пара не створиться зовсім.
   * З блокуванням друга транзакція чекає, доки перша завершиться, і вже бачить її лайк.
   * Блокуємо в однаковому порядку (за id), інакше А чекала б Б, а Б — А (взаємне блокування).
   */
  async rate(userId: string, dto: CreateInteractionDto): Promise<InteractionResult> {
    const { toUserId, type } = dto;
    if (toUserId === userId) throw new BadRequestException('Не можна оцінити власну анкету');

    try {
      return await this.prisma.$transaction(async (tx) => {
        for (const id of [userId, toUserId].sort()) await lockUser(tx, id);

        const myProfile = await tx.profile.findUnique({
          where: { userId },
          select: { userId: true },
        });
        if (!myProfile) throw new ForbiddenException(NO_PROFILE);

        // Оцінити можна лише активного звичайного користувача з анкетою
        const target = await tx.user.findFirst({
          where: { id: toUserId, role: 'USER', status: 'ACTIVE', profile: { isNot: null } },
          select: {
            id: true,
            name: true,
            photos: { orderBy: { position: 'asc' }, take: 1, select: { fileName: true } },
          },
        });
        if (!target) throw new NotFoundException('Анкету не знайдено');

        // Повторна оцінка впреться в @@unique([fromUserId, toUserId]) -> P2002 -> 409 (нижче)
        await tx.interaction.create({ data: { fromUserId: userId, toUserId, type } });
        // Оцінену анкету прибираємо з черги — /next покаже наступну
        await tx.recommendationQueueItem.deleteMany({ where: { userId, candidateId: toUserId } });

        if (type === 'SKIP') return { matched: false };

        const reverse = await tx.interaction.findUnique({
          where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: userId } },
          select: { type: true },
        });
        if (reverse?.type !== 'LIKE') return { matched: false };

        // Пара зберігається один раз: менший id — userA
        const [userAId, userBId] = userId < toUserId ? [userId, toUserId] : [toUserId, userId];
        const { count } = await tx.match.createMany({
          data: [{ userAId, userBId }],
          skipDuplicates: true,
        });
        if (count === 0) return { matched: false };

        const match = await tx.match.findUniqueOrThrow({
          where: { userAId_userBId: { userAId, userBId } },
          select: { id: true },
        });
        const photo = target.photos[0];
        return {
          matched: true,
          matchId: match.id,
          user: {
            id: target.id,
            name: target.name,
            photoUrl: photo ? this.files.url(photo.fileName) : null,
          },
        };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(ALREADY_RATED);
      }
      throw error;
    }
  }
}
