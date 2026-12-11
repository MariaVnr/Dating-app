import { ForbiddenException } from '@nestjs/common';
import type { ComplaintReason, Prisma, PrismaClient } from '@prisma/client';
import { BLOCK_REASON_LABELS, ERROR_CODES, type BlockInfo } from '@dating/shared';

/** Prisma-клієнт або транзакція — функції працюють з обома. */
type Db = PrismaClient | Prisma.TransactionClient;

export const BLOCK_SELECT = {
  status: true,
  blockedUntil: true,
  blockReason: true,
  blockComment: true,
} satisfies Prisma.UserSelect;

/** Дані для зняття блокування: статус ACTIVE і порожні поля блокування. */
export const UNBLOCKED_DATA = {
  status: 'ACTIVE',
  blockedUntil: null,
  blockReason: null,
  blockComment: null,
  blockedAt: null,
} satisfies Prisma.UserUpdateInput;

interface BlockFields {
  status: string;
  blockedUntil: Date | null;
}

/** Тимчасове блокування, строк якого минув. Безстрокове (blockedUntil = null) не минає ніколи. */
export function isBlockExpired(user: BlockFields, now = new Date()): boolean {
  return user.status === 'BLOCKED' && user.blockedUntil !== null && user.blockedUntil <= now;
}

/**
 * Знімає всі прострочені тимчасові блокування одним запитом. Окремого планувальника немає:
 * функцію викликають там, де статус має бути актуальним (списки адміністратора).
 */
export async function releaseExpiredBlocks(db: Db, now = new Date()): Promise<number> {
  const { count } = await db.user.updateMany({
    where: { status: 'BLOCKED', blockedUntil: { lte: now } },
    data: UNBLOCKED_DATA,
  });
  return count;
}

/**
 * Знімає блокування одного користувача, якщо строк минув (вхід і guard).
 * Умова в where: якщо адміністратор тим часом заблокував знову — нічого не зміниться.
 */
export async function releaseExpiredBlock(db: Db, userId: string, now = new Date()) {
  await db.user.updateMany({
    where: { id: userId, status: 'BLOCKED', blockedUntil: { lte: now } },
    data: UNBLOCKED_DATA,
  });
}

/** Опис блокування для адміністратора і для екрана заблокованого. */
export async function blockInfoFor(
  db: Db,
  user: {
    id: string;
    blockedUntil: Date | null;
    blockReason: ComplaintReason | null;
    blockComment: string | null;
  },
): Promise<BlockInfo> {
  // Причина обов'язкова при блокуванні; OTHER — запас на випадок старих даних без неї
  const reason = user.blockReason ?? 'OTHER';
  return {
    reason,
    reasonLabel: BLOCK_REASON_LABELS[reason],
    comment: user.blockComment,
    until: user.blockedUntil?.toISOString() ?? null,
    complaints: await db.complaint.count({ where: { targetId: user.id } }),
  };
}

export const ACCOUNT_BLOCKED_MESSAGE = 'Акаунт заблоковано адміністратором';

/**
 * Вхід (UC-02) і кожен запит (JwtAuthGuard): заблокованого не пускаємо.
 * Строк тимчасового блокування минув — знімаємо блокування й пускаємо далі.
 * Ще діє — 403 ACCOUNT_BLOCKED з описом блокування (клієнт показує екран 13c).
 * tokenVersion не змінюємо: статус і так перевіряється в кожному запиті, а клієнт має
 * отримати саме ACCOUNT_BLOCKED, а не «Сесію завершено».
 */
export async function ensureNotBlocked(
  db: Db,
  user: {
    id: string;
    status: string;
    blockedUntil: Date | null;
    blockReason: ComplaintReason | null;
    blockComment: string | null;
  },
): Promise<void> {
  if (user.status !== 'BLOCKED') return;
  if (isBlockExpired(user)) {
    await releaseExpiredBlock(db, user.id);
    return;
  }
  throw new ForbiddenException({
    message: ACCOUNT_BLOCKED_MESSAGE,
    code: ERROR_CODES.ACCOUNT_BLOCKED,
    blocked: await blockInfoFor(db, user),
  });
}
