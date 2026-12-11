import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { collaborativeEnabled, collaborativeScores } from './scoring';

/** Колаборативна фільтрація kNN  */
@Injectable()
export class CollaborativeService {
  constructor(private readonly prisma: PrismaService) {}

  /** CF вмикається від 20 оцінок (n) і 3 лайків — раніше даних про смаки замало. */
  isActive(n: number, likes: number): boolean {
    return collaborativeEnabled(n, likes);
  }

  /**
   * CF для кожного кандидата (0, якщо сусідів немає).
   */
  async scores(
    userId: string,
    candidateIds: string[],
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Map<string, number>> {
    // L(u) — кого лайкнув користувач
    const mine = await db.interaction.findMany({
      where: { fromUserId: userId, type: 'LIKE' },
      select: { toUserId: true },
    });
    const userLikes = mine.map((i) => i.toUserId);

    // Сусіди — ті, хто лайкнув хоча б одну анкету
    const rows = await db.interaction.findMany({
      where: {
        type: 'LIKE',
        fromUserId: { not: userId },
        fromUser: { interactionsSent: { some: { type: 'LIKE', toUserId: { in: userLikes } } } },
      },
      select: { fromUserId: true, toUserId: true },
    });

    const neighbourLikes = new Map<string, Set<string>>();
    for (const { fromUserId, toUserId } of rows) {
      const likes = neighbourLikes.get(fromUserId) ?? new Set<string>();
      likes.add(toUserId);
      neighbourLikes.set(fromUserId, likes);
    }
    return collaborativeScores(userLikes, neighbourLikes, candidateIds);
  }
}
