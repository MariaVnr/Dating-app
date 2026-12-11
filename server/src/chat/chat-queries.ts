import type { Prisma } from '@prisma/client';
import { calculateAge, type ChatMessage, type ChatPartner } from '@dating/shared';

export const CHAT_NOT_FOUND = 'Чат не знайдено';

export function activeChatWhere(userId: string): Prisma.MatchWhereInput {
  return {
    deletedAt: null,
    OR: [
      { userAId: userId, userB: { status: 'ACTIVE' } },
      { userBId: userId, userA: { status: 'ACTIVE' } },
    ],
  };
}

export function userMatchesArgs(userId: string) {
  return {
    where: { deletedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
    select: { id: true, userAId: true, userBId: true },
  } satisfies Prisma.MatchFindManyArgs;
}

export const PARTNER_SELECT = {
  id: true,
  name: true,
  birthDate: true,
  photos: { orderBy: { position: 'asc' }, take: 1, select: { fileName: true } },
} satisfies Prisma.UserSelect;

export type PartnerRow = Prisma.UserGetPayload<{ select: typeof PARTNER_SELECT }>;

export function toChatPartner(
  user: PartnerRow,
  url: (fileName: string) => string,
  online: boolean,
): ChatPartner {
  const photo = user.photos[0];
  return {
    userId: user.id,
    name: user.name,
    age: calculateAge(user.birthDate),
    photoUrl: photo ? url(photo.fileName) : null,
    online,
  };
}

/** Другий учасник пари. */
export function partnerIdOf(match: { userAId: string; userBId: string }, userId: string): string {
  return match.userAId === userId ? match.userBId : match.userAId;
}

export function toChatMessage(m: {
  id: string;
  matchId: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
}): ChatMessage {
  return {
    id: m.id,
    matchId: m.matchId,
    senderId: m.senderId,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
    readAt: m.readAt?.toISOString() ?? null,
  };
}

export async function lockMatch(tx: Prisma.TransactionClient, matchId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
}
