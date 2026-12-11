import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ComplaintCreated, CreateComplaintDto } from '@dating/shared';
import { lockUser } from '../common/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { NO_PROFILE, PROFILE_NOT_FOUND } from '../recommendations/profile-card.service';

export const OWN_COMPLAINT = 'Не можна поскаржитися на власну анкету';
export const ALREADY_COMPLAINED = 'Ви вже поскаржилися на цей профіль';

/** подання скарг (UC-08; FR-16, FR-17). */
@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * FR-17: скарга на профіль. Якщо автор ще не оцінював анкету, у тій самій транзакції
   * записується пропуск (SKIP) і анкета прибирається з черги — профіль більше не показується.
   *
   * Обидва рядки User блокуються в тому ж порядку (за id), що й в InteractionsService.rate:
   * одночасні скарга і лайк на ту саму анкету виконуються по черзі, а не впираються в @@unique.
   */
  async create(reporterId: string, dto: CreateComplaintDto): Promise<ComplaintCreated> {
    const { targetId, reason } = dto;
    if (targetId === reporterId) throw new BadRequestException(OWN_COMPLAINT);

    return this.prisma.$transaction(async (tx) => {
      for (const id of [reporterId, targetId].sort()) await lockUser(tx, id);

      const myProfile = await tx.profile.findUnique({
        where: { userId: reporterId },
        select: { userId: true },
      });
      if (!myProfile) throw new ForbiddenException(NO_PROFILE);

      const target = await tx.user.findFirst({
        where: { id: targetId, role: 'USER', status: 'ACTIVE', profile: { isNot: null } },
        select: { id: true },
      });
      if (!target) throw new NotFoundException(PROFILE_NOT_FOUND);

      // Повторна скарга заборонена, лише поки попередню ще не розглянуто
      const pending = await tx.complaint.findFirst({
        where: { reporterId, targetId, status: 'PENDING' },
        select: { id: true },
      });
      if (pending) throw new ConflictException(ALREADY_COMPLAINED);

      const rating = await tx.interaction.findUnique({
        where: { fromUserId_toUserId: { fromUserId: reporterId, toUserId: targetId } },
        select: { type: true },
      });
      if (!rating) {
        await tx.interaction.create({
          data: { fromUserId: reporterId, toUserId: targetId, type: 'SKIP' },
        });
        await tx.recommendationQueueItem.deleteMany({
          where: { userId: reporterId, candidateId: targetId },
        });
      }

      const complaint = await tx.complaint.create({
        data: { reporterId, targetId, reason, comment: dto.comment || null },
        select: { id: true },
      });
      return { id: complaint.id };
    });
  }
}
