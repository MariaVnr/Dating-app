import { NotFoundException } from '@nestjs/common';
import { sendMessageSchema } from '@dating/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { ChatGateway } from './chat.gateway';
import { CHAT_NOT_FOUND } from './chat-queries';
import { ChatService, MESSAGES_PAGE } from './chat.service';

const prisma = {
  match: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  message: {
    groupBy: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  user: { update: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(), // lockMatch
};
const files = { url: (name: string) => `/uploads/${name}` };
const gateway = { emitToUser: jest.fn(), isOnline: jest.fn() };
const service = new ChatService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
  gateway as unknown as ChatGateway,
);

const ME = 'me';
const person = (id: string, name: string) => ({
  id,
  name,
  birthDate: new Date('2000-01-01T00:00:00Z'),
  photos: id === 'p1' ? [{ fileName: 'p1.jpg' }] : [],
});
/** Пара: я — userB, співрозмовник — userA (порядок не має значення для сервісу). */
const chat = (id: string, partnerId: string, createdAt: string, messages?: object[]) => ({
  id,
  createdAt: new Date(createdAt),
  userAId: partnerId,
  userBId: ME,
  userA: person(partnerId, `Ім'я ${partnerId}`),
  userB: person(ME, 'Олена'),
  ...(messages && { messages }),
});
const msg = (id: string, senderId: string, createdAt: string, readAt: string | null = null) => ({
  id,
  matchId: 'm1',
  senderId,
  text: `текст ${id}`,
  createdAt: new Date(createdAt),
  readAt: readAt ? new Date(readAt) : null,
});

/** Те, що має бути в where кожного запиту чату: не видалений, я учасник, співрозмовник ACTIVE. */
const ACTIVE_CHAT = {
  deletedAt: null,
  OR: [
    { userAId: ME, userB: { status: 'ACTIVE' } },
    { userBId: ME, userA: { status: 'ACTIVE' } },
  ],
};

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
  prisma.match.findFirst.mockResolvedValue(chat('m1', 'p1', '2026-12-01T10:00:00Z'));
  prisma.message.groupBy.mockResolvedValue([]);
  gateway.isOnline.mockReturnValue(false);
});

describe('ChatService.list', () => {
  it('фільтр: лише невидалені пари, де я учасник, а співрозмовник ACTIVE', async () => {
    prisma.match.findMany.mockResolvedValue([]);

    await service.list(ME);

    expect(prisma.match.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: ACTIVE_CHAT }),
    );
  });

  it('без повідомлень — у «Нових метчах» (новіші перші), з ними — у чатах за останнім', async () => {
    prisma.match.findMany.mockResolvedValue([
      chat('new-old', 'p2', '2026-12-01T10:00:00Z', []),
      chat('chat-old', 'p3', '2026-11-01T10:00:00Z', [msg('a', 'p3', '2026-12-02T10:00:00Z')]),
      chat('new-fresh', 'p4', '2026-12-05T10:00:00Z', []),
      chat('chat-fresh', 'p1', '2026-11-02T10:00:00Z', [msg('b', ME, '2026-12-03T10:00:00Z')]),
    ]);

    const list = await service.list(ME);

    expect(list.newMatches.map((c) => c.matchId)).toEqual(['new-fresh', 'new-old']);
    expect(list.chats.map((c) => c.matchId)).toEqual(['chat-fresh', 'chat-old']);
    expect(list.newMatches[0].lastMessage).toBeNull();
  });

  it('співрозмовник — інший учасник пари, з фото, віком і online', async () => {
    prisma.match.findMany.mockResolvedValue([chat('m1', 'p1', '2026-12-01T10:00:00Z', [])]);
    gateway.isOnline.mockImplementation((id: string) => id === 'p1');

    const [item] = (await service.list(ME)).newMatches;

    expect(item.partner).toEqual({
      userId: 'p1',
      name: "Ім'я p1",
      age: expect.any(Number),
      photoUrl: '/uploads/p1.jpg',
      online: true,
    });
  });

  it('unread — повідомлення співрозмовника без readAt; unreadChats — чати з ними', async () => {
    prisma.match.findMany.mockResolvedValue([
      chat('m1', 'p1', '2026-11-01T10:00:00Z', [msg('a', 'p1', '2026-12-02T10:00:00Z')]),
      chat('m2', 'p2', '2026-11-01T10:00:00Z', [msg('b', ME, '2026-12-01T10:00:00Z')]),
    ]);
    prisma.message.groupBy.mockResolvedValue([{ matchId: 'm1', _count: { _all: 3 } }]);

    const list = await service.list(ME);

    expect(prisma.message.groupBy).toHaveBeenCalledWith({
      by: ['matchId'],
      where: { matchId: { in: ['m1', 'm2'] }, senderId: { not: ME }, readAt: null },
      _count: { _all: true },
    });
    expect(list.chats.map((c) => c.unread)).toEqual([3, 0]);
    expect(list.unreadChats).toBe(1);
  });
});

describe('ChatService.details', () => {
  it('чужий, видалений чи з заблокованим — 404 «Чат не знайдено»', async () => {
    prisma.match.findFirst.mockResolvedValue(null);

    await expect(service.details(ME, 'm1')).rejects.toThrow(new NotFoundException(CHAT_NOT_FOUND));
    expect(prisma.match.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'm1', ...ACTIVE_CHAT } }),
    );
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });

  it('останні 50 від старих до нових; 51-й означає hasMore', async () => {
    // findMany повертає від нових до старих: m50 — найновіше
    const rows = Array.from({ length: MESSAGES_PAGE + 1 }, (_, i) =>
      msg(`m${MESSAGES_PAGE - i}`, 'p1', new Date(Date.UTC(2026, 11, 1, 0, 60 - i)).toISOString()),
    );
    prisma.message.findMany.mockResolvedValue(rows);

    const details = await service.details(ME, 'm1');

    expect(prisma.message.findMany).toHaveBeenCalledWith({
      where: { matchId: 'm1' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGES_PAGE + 1,
    });
    expect(details.hasMore).toBe(true);
    expect(details.messages).toHaveLength(MESSAGES_PAGE);
    expect(details.messages[0].id).toBe('m1'); // найстаріше з п'ятдесяти
    expect(details.messages.at(-1)!.id).toBe('m50');
  });

  it('before: лише старші за вказане повідомлення; останню сторінку — hasMore: false', async () => {
    const at = new Date('2026-12-01T10:00:00Z');
    prisma.message.findFirst.mockResolvedValue({ id: 'cur', createdAt: at });
    prisma.message.findMany.mockResolvedValue([msg('old', 'p1', '2026-11-30T10:00:00Z')]);

    const details = await service.details(ME, 'm1', 'cur');

    expect(prisma.message.findFirst).toHaveBeenCalledWith({
      where: { id: 'cur', matchId: 'm1' },
      select: { id: true, createdAt: true },
    });
    expect(prisma.message.findMany.mock.calls[0][0].where).toEqual({
      matchId: 'm1',
      OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: 'cur' } }],
    });
    expect(details.hasMore).toBe(false);
  });

  it('before з чужого чату — 404', async () => {
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(service.details(ME, 'm1', 'x')).rejects.toThrow(NotFoundException);
  });
});

describe('ChatService.send', () => {
  const created = msg('new', ME, '2026-12-11T10:00:00Z');

  it('блокує Match до перевірки, зберігає, оновлює lastActiveAt, шле обом', async () => {
    prisma.message.create.mockResolvedValue(created);

    const result = await service.send(ME, 'm1', { text: 'Привіт' });

    const [sql, id] = prisma.$queryRaw.mock.calls[0] as [string[], string];
    expect(sql.join('?')).toBe('SELECT id FROM "Match" WHERE id = ? FOR UPDATE');
    expect(id).toBe('m1');
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.match.findFirst.mock.invocationCallOrder[0],
    );
    expect(prisma.message.create).toHaveBeenCalledWith({
      data: { matchId: 'm1', senderId: ME, text: 'Привіт' },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: ME },
      data: { lastActiveAt: expect.any(Date) },
    });
    expect(result).toEqual({
      id: 'new',
      matchId: 'm1',
      senderId: ME,
      text: 'текст new',
      createdAt: '2026-12-11T10:00:00.000Z',
      readAt: null,
    });
    expect(gateway.emitToUser.mock.calls).toEqual([
      ['p1', 'message:new', result],
      [ME, 'message:new', result],
    ]);
  });

  it('текст обрізається ще в ZodValidationPipe — у БД іде без пробілів по краях', async () => {
    prisma.message.create.mockResolvedValue(created);
    const dto = new ZodValidationPipe(sendMessageSchema).transform({ text: '  Привіт  \n' });

    await service.send(ME, 'm1', dto);

    expect(prisma.message.create.mock.calls[0][0].data.text).toBe('Привіт');
  });

  it('чат видалено (або чужий) — 404, нічого не створюється й не надсилається', async () => {
    prisma.match.findFirst.mockResolvedValue(null);

    await expect(service.send(ME, 'm1', { text: 'Привіт' })).rejects.toThrow(
      new NotFoundException(CHAT_NOT_FOUND),
    );
    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
});

describe('ChatService.markRead', () => {
  it('позначає непрочитані повідомлення співрозмовника і шле йому message:read', async () => {
    prisma.message.updateMany.mockResolvedValue({ count: 2 });

    const { readAt } = await service.markRead(ME, 'm1');

    expect(prisma.message.updateMany).toHaveBeenCalledWith({
      where: { matchId: 'm1', senderId: 'p1', readAt: null },
      data: { readAt: new Date(readAt) },
    });
    expect(gateway.emitToUser).toHaveBeenCalledWith('p1', 'message:read', {
      matchId: 'm1',
      readAt,
    });
  });

  it('нічого не змінилось — подію не надсилаємо', async () => {
    prisma.message.updateMany.mockResolvedValue({ count: 0 });

    await service.markRead(ME, 'm1');

    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });

  it('чужий чат — 404', async () => {
    prisma.match.findFirst.mockResolvedValue(null);

    await expect(service.markRead(ME, 'm1')).rejects.toThrow(NotFoundException);
    expect(prisma.message.updateMany).not.toHaveBeenCalled();
  });
});

describe('ChatService.remove', () => {
  it('блокує Match, ставить deletedAt і шле chat:deleted обом', async () => {
    await service.remove(ME, 'm1');

    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.match.findFirst.mock.invocationCallOrder[0],
    );
    expect(prisma.match.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { deletedAt: expect.any(Date) },
    });
    expect(gateway.emitToUser.mock.calls).toEqual([
      ['p1', 'chat:deleted', { matchId: 'm1' }],
      [ME, 'chat:deleted', { matchId: 'm1' }],
    ]);
  });

  it('повторне видалення — 404 (deletedAt уже стоїть, findFirst нічого не знаходить)', async () => {
    prisma.match.findFirst.mockResolvedValue(null);

    await expect(service.remove(ME, 'm1')).rejects.toThrow(new NotFoundException(CHAT_NOT_FOUND));
    expect(prisma.match.update).not.toHaveBeenCalled();
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
});
