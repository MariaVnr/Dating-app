import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { ChatGateway } from '../chat/chat.gateway';
import type { MailService } from '../mail/mail.service';
import type { FileStorageService } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ALREADY_BLOCKED,
  ALREADY_REVIEWED,
  AdminService,
  CANNOT_BLOCK_ADMIN,
  COMPLAINT_NOT_FOUND,
  EMAIL_NOT_CONFIRMED,
  NOT_BLOCKED,
  USER_NOT_FOUND,
} from './admin.service';

const prisma = {
  user: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  recommendationQueueItem: { deleteMany: jest.fn() },
  match: { findMany: jest.fn() },
  complaint: {
    groupBy: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(), // lockUser
};
const files = { url: (name: string) => `/uploads/${name}` };
const mail = { sendBlocked: jest.fn() };
const gateway = { userRemoved: jest.fn() };
const service = new AdminService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
  mail as unknown as MailService,
  gateway as unknown as ChatGateway,
);

const userRow = {
  id: 'u1',
  name: 'Ірина',
  birthDate: new Date('2000-01-01T00:00:00Z'),
  email: 'iryna@test.ua',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  status: 'ACTIVE',
  blockedUntil: null,
  photos: [{ fileName: 'p1.png' }],
  _count: { complaintsReceived: 2 },
};

beforeEach(() => {
  jest.resetAllMocks();
  prisma.user.updateMany.mockResolvedValue({ count: 0 });
  prisma.user.findMany.mockResolvedValue([userRow]);
  prisma.user.count.mockResolvedValue(1);
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
});

const lastWhere = () => (prisma.user.findMany.mock.calls[0][0] as { where: unknown }).where;

describe('AdminService.listUsers (UC-18)', () => {
  it('без фільтрів: лише USER, новіші вище, перша сторінка; рядок з віком, фото і скаргами', async () => {
    const page = await service.listUsers({ status: 'ALL', page: 1 });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { role: 'USER' },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      }),
    );
    expect(page).toEqual({
      items: [
        {
          id: 'u1',
          name: 'Ірина',
          age: 26,
          email: 'iryna@test.ua',
          createdAt: '2026-12-01T10:00:00.000Z',
          status: 'ACTIVE',
          blockedUntil: null,
          complaints: 2,
          photoUrl: '/uploads/p1.png',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('спершу знімає прострочені блокування', async () => {
    await service.listUsers({ status: 'ALL', page: 1 });
    expect(prisma.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'BLOCKED', blockedUntil: { lte: expect.any(Date) } },
        data: expect.objectContaining({ status: 'ACTIVE', blockedUntil: null }),
      }),
    );
    expect(prisma.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.user.findMany.mock.invocationCallOrder[0],
    );
  });

  it('статус, пошук за ім’ям або email (ILIKE) і сторінка 3', async () => {
    await service.listUsers({ status: 'BLOCKED', q: 'ір', page: 3 });

    expect(lastWhere()).toEqual({
      role: 'USER',
      status: 'BLOCKED',
      OR: [
        { name: { contains: 'ір', mode: 'insensitive' } },
        { email: { contains: 'ір', mode: 'insensitive' } },
      ],
    });
    expect(prisma.user.findMany.mock.calls[0][0]).toMatchObject({ skip: 40 });
  });

  it('minComplaints: groupBy з having за _count, далі фільтр за id', async () => {
    prisma.complaint.groupBy.mockResolvedValue([{ targetId: 'u1' }, { targetId: 'u7' }]);

    await service.listUsers({ status: 'ALL', minComplaints: 3, page: 1 });

    expect(prisma.complaint.groupBy).toHaveBeenCalledWith({
      by: ['targetId'],
      having: { targetId: { _count: { gte: 3 } } },
    });
    expect(lastWhere()).toEqual({ role: 'USER', id: { in: ['u1', 'u7'] } });
  });

  it('minComplaints = 0 — фільтр не потрібен', async () => {
    await service.listUsers({ status: 'ALL', minComplaints: 0, page: 1 });
    expect(prisma.complaint.groupBy).not.toHaveBeenCalled();
  });
});

describe('AdminService.getUser (UC-18)', () => {
  it('немає такого USER (або це адміністратор) — 404', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.getUser('x')).rejects.toThrow(new NotFoundException(USER_NOT_FOUND));
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'x', role: 'USER' } }),
    );
  });

  it('заблокований: анкета, усі фото, скарги й опис блокування', async () => {
    prisma.user.findFirst.mockResolvedValue({
      ...userRow,
      status: 'BLOCKED',
      blockedUntil: new Date('2026-12-20T12:00:00Z'),
      blockReason: 'SPAM',
      blockComment: 'Реклама в описі',
      gender: 'FEMALE',
      photos: [
        { id: 'p1', fileName: 'p1.png' },
        { id: 'p2', fileName: 'p2.png' },
      ],
      profile: {
        city: 'Київ',
        goal: 'FRIENDSHIP',
        bio: 'Привіт',
        interests: [{ interest: { name: 'Кава' } }],
      },
      complaintsReceived: [
        {
          id: 'c1',
          createdAt: new Date('2026-12-05T09:00:00Z'),
          reason: 'SPAM',
          status: 'RESOLVED',
          comment: null,
          reporter: { id: 'u2', name: 'Олег' },
        },
      ],
    });
    prisma.complaint.count.mockResolvedValue(1);

    const details = await service.getUser('u1');

    expect(details).toMatchObject({
      status: 'BLOCKED',
      photoUrl: '/uploads/p1.png',
      profile: {
        city: 'Київ',
        interests: ['Кава'],
        photos: [
          { id: 'p1', url: '/uploads/p1.png' },
          { id: 'p2', url: '/uploads/p2.png' },
        ],
      },
      block: {
        reason: 'SPAM',
        reasonLabel: 'Спам або реклама',
        comment: 'Реклама в описі',
        until: '2026-12-20T12:00:00.000Z',
        complaints: 1,
      },
      complaintsList: [
        { id: 'c1', createdAt: '2026-12-05T09:00:00.000Z', reporter: { name: 'Олег' } },
      ],
    });
  });

  it('активний без анкети — profile: null, block: null', async () => {
    prisma.user.findFirst.mockResolvedValue({
      ...userRow,
      gender: 'MALE',
      blockReason: null,
      blockComment: null,
      profile: null,
      photos: [],
      complaintsReceived: [],
    });
    expect(await service.getUser('u1')).toMatchObject({
      profile: null,
      block: null,
      photoUrl: null,
    });
  });
});

describe('AdminService — скарги (UC-11)', () => {
  const complaintRow = {
    id: 'c1',
    createdAt: new Date('2026-12-10T08:00:00Z'),
    reason: 'FAKE_PROFILE',
    status: 'PENDING',
    target: {
      id: 'u1',
      name: 'Ірина',
      birthDate: new Date('2000-01-01T00:00:00Z'),
      status: 'ACTIVE',
      photos: [],
      _count: { complaintsReceived: 3 },
    },
    reporter: { id: 'u2', name: 'Олег' },
  };
  const listWhere = () => (prisma.complaint.findMany.mock.calls[0][0] as { where: unknown }).where;

  beforeEach(() => {
    prisma.complaint.findMany.mockResolvedValue([complaintRow]);
    prisma.complaint.count.mockResolvedValue(4);
  });

  it('нові (PENDING): рядок, сторінка і лічильники панелі', async () => {
    prisma.complaint.count
      .mockResolvedValueOnce(1) // total
      .mockResolvedValueOnce(5) // pending
      .mockResolvedValueOnce(2) // closedThisWeek
      .mockResolvedValueOnce(9); // all
    prisma.user.count.mockResolvedValue(3); // blockedAccounts

    const page = await service.listComplaints({ status: 'PENDING', page: 1 });

    expect(listWhere()).toEqual({ status: 'PENDING' });
    expect(page).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 20,
      stats: { all: 9, pending: 5, closedThisWeek: 2, blockedAccounts: 3 },
      items: [
        {
          id: 'c1',
          createdAt: '2026-12-10T08:00:00.000Z',
          target: { id: 'u1', age: 26, photoUrl: null, status: 'ACTIVE', complaints: 3 },
          reporter: { id: 'u2', name: 'Олег' },
        },
      ],
    });
    expect(prisma.user.count).toHaveBeenCalledWith({ where: { role: 'USER', status: 'BLOCKED' } });
  });

  it('закриті = RESOLVED або REJECTED; причина і пошук за ім’ям/email цілі', async () => {
    await service.listComplaints({ status: 'CLOSED', reason: 'SPAM', q: 'ір', page: 1 });
    expect(listWhere()).toEqual({
      status: { in: ['RESOLVED', 'REJECTED'] },
      reason: 'SPAM',
      target: {
        OR: [
          { name: { contains: 'ір', mode: 'insensitive' } },
          { email: { contains: 'ір', mode: 'insensitive' } },
        ],
      },
    });
  });

  it('усі — без фільтра статусу', async () => {
    await service.listComplaints({ status: 'ALL', page: 2 });
    expect(listWhere()).toEqual({});
    expect(prisma.complaint.findMany.mock.calls[0][0]).toMatchObject({ skip: 20 });
  });

  it('картка скарги: коментар, email цілі, інші скарги на неї', async () => {
    prisma.complaint.findUnique.mockResolvedValue({
      ...complaintRow,
      comment: 'Фото з інтернету',
      resolvedAt: null,
      target: {
        ...complaintRow.target,
        email: 'iryna@test.ua',
        createdAt: new Date('2026-11-01T00:00:00Z'),
      },
    });
    prisma.complaint.findMany.mockResolvedValue([
      { id: 'c0', createdAt: new Date('2026-12-01T00:00:00Z'), reason: 'SPAM', status: 'REJECTED' },
    ]);

    const details = await service.getComplaint('c1');

    expect(prisma.complaint.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { targetId: 'u1', id: { not: 'c1' } } }),
    );
    expect(details).toMatchObject({
      comment: 'Фото з інтернету',
      resolvedAt: null,
      target: { email: 'iryna@test.ua', createdAt: '2026-11-01T00:00:00.000Z', complaints: 3 },
      otherComplaints: [{ id: 'c0', createdAt: '2026-12-01T00:00:00.000Z', status: 'REJECTED' }],
    });
  });

  it('картка неіснуючої скарги — 404', async () => {
    prisma.complaint.findUnique.mockResolvedValue(null);
    await expect(service.getComplaint('x')).rejects.toThrow(
      new NotFoundException(COMPLAINT_NOT_FOUND),
    );
  });

  describe('відхилення', () => {
    beforeEach(() => {
      prisma.complaint.findUnique.mockResolvedValue({ targetId: 'u1' });
    });

    it('PENDING -> REJECTED з resolvedAt; статус перечитується після блокування цілі', async () => {
      prisma.complaint.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING' });

      expect(await service.rejectComplaint('c1')).toEqual({ status: 'REJECTED' });

      expect(prisma.$queryRaw.mock.calls[0][1]).toBe('u1');
      expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.complaint.findUniqueOrThrow.mock.invocationCallOrder[0],
      );
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { status: 'REJECTED', resolvedAt: expect.any(Date) },
      });
    });

    it.each(['REJECTED', 'RESOLVED'])('уже %s — 409, нічого не змінюється', async (status) => {
      prisma.complaint.findUniqueOrThrow.mockResolvedValue({ status });
      await expect(service.rejectComplaint('c1')).rejects.toThrow(
        new ConflictException(ALREADY_REVIEWED),
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('неіснуюча скарга — 404', async () => {
      prisma.complaint.findUnique.mockResolvedValue(null);
      await expect(service.rejectComplaint('x')).rejects.toThrow(
        new NotFoundException(COMPLAINT_NOT_FOUND),
      );
    });
  });

  it('лічильник для бейджа — лише нові скарги', async () => {
    prisma.complaint.count.mockResolvedValue(7);
    expect(await service.pendingCount()).toEqual({ pending: 7 });
    expect(prisma.complaint.count).toHaveBeenCalledWith({ where: { status: 'PENDING' } });
  });
});

describe('AdminService — блокування (UC-12)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const details = { id: 'u1' }; // getUser перевірено окремо — тут лише що його повернули
  const target = (over: object = {}) => ({
    role: 'USER',
    email: 'iryna@test.ua',
    status: 'ACTIVE',
    blockedUntil: null,
    ...over,
  });
  const updateData = () =>
    (prisma.user.update.mock.calls[0][0] as { data: Record<string, unknown> }).data;

  beforeEach(() => {
    jest.spyOn(service, 'getUser').mockResolvedValue(details as never);
    prisma.user.findUnique.mockResolvedValue(target());
    mail.sendBlocked.mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('тимчасово на 7 днів: статус, поля, скарги RESOLVED, черги очищено, лист', async () => {
    const before = Date.now();
    expect(
      await service.blockUser('admin', 'u1', {
        type: 'TEMPORARY',
        days: 7,
        reason: 'SPAM',
        comment: 'Реклама',
      }),
    ).toBe(details);

    const data = updateData();
    expect(data).toMatchObject({
      status: 'BLOCKED',
      blockReason: 'SPAM',
      blockComment: 'Реклама',
      blockedAt: expect.any(Date),
    });
    const until = (data.blockedUntil as Date).getTime();
    expect(until - before).toBeGreaterThanOrEqual(7 * DAY);
    expect(until - before).toBeLessThan(7 * DAY + 5000);

    expect(prisma.complaint.updateMany).toHaveBeenCalledWith({
      where: { targetId: 'u1', status: 'PENDING' },
      data: { status: 'RESOLVED', resolvedAt: expect.any(Date) },
    });
    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { candidateId: 'u1' },
    });
    expect(mail.sendBlocked).toHaveBeenCalledWith('iryna@test.ua', {
      reason: 'Спам або реклама',
      until: data.blockedUntil,
      comment: 'Реклама',
    });
    // Лист — лише після транзакції
    expect(mail.sendBlocked.mock.invocationCallOrder[0]).toBeGreaterThan(
      prisma.recommendationQueueItem.deleteMany.mock.invocationCallOrder[0],
    );
  });

  it('безстроково: blockedUntil = null, порожній коментар — null', async () => {
    await service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'FAKE_PROFILE' });

    expect(updateData()).toMatchObject({ blockedUntil: null, blockComment: null });
    expect(mail.sendBlocked).toHaveBeenCalledWith('iryna@test.ua', {
      reason: 'Фейковий профіль / шахрайство',
      until: null,
      comment: null,
    });
  });

  it("після транзакції: відключає сокети заблокованого і шле 'chat:deleted' партнерам", async () => {
    const matches = [{ id: 'm1', userAId: 'u1', userBId: 'u2' }];
    prisma.match.findMany.mockResolvedValue(matches);

    await service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' });

    expect(gateway.userRemoved).toHaveBeenCalledWith('u1', matches);
  });

  it('помилка (вже заблоковано) — сокетів не чіпаємо', async () => {
    prisma.user.findUnique.mockResolvedValue(target({ status: 'BLOCKED' }));

    await expect(
      service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' }),
    ).rejects.toThrow(ConflictException);
    expect(gateway.userRemoved).not.toHaveBeenCalled();
  });

  it('спершу блокує рядок User, потім читає', async () => {
    await service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' });
    expect(prisma.$queryRaw.mock.calls[0][1]).toBe('u1');
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.user.findUnique.mock.invocationCallOrder[0],
    );
  });

  it('помилка пошти не скасовує блокування і не дає 500', async () => {
    mail.sendBlocked.mockRejectedValue(new Error('SMTP недоступний'));

    await expect(
      service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' }),
    ).resolves.toBe(details);
    expect(prisma.user.update).toHaveBeenCalled();
  });

  it('уже заблоковано (строк ще діє) — 409, нічого не змінюється, листа немає', async () => {
    prisma.user.findUnique.mockResolvedValue(
      target({ status: 'BLOCKED', blockedUntil: new Date(Date.now() + DAY) }),
    );

    await expect(
      service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' }),
    ).rejects.toThrow(new ConflictException(ALREADY_BLOCKED));
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(mail.sendBlocked).not.toHaveBeenCalled();
  });

  it('безстрокове блокування теж — 409', async () => {
    prisma.user.findUnique.mockResolvedValue(target({ status: 'BLOCKED', blockedUntil: null }));
    await expect(
      service.blockUser('admin', 'u1', { type: 'TEMPORARY', days: 1, reason: 'SPAM' }),
    ).rejects.toThrow(new ConflictException(ALREADY_BLOCKED));
  });

  it('email не підтверджено (PENDING) — 409, нічого не змінюється, листа немає', async () => {
    prisma.user.findUnique.mockResolvedValue(target({ status: 'PENDING' }));

    await expect(
      service.blockUser('admin', 'u1', { type: 'TEMPORARY', days: 7, reason: 'SPAM' }),
    ).rejects.toThrow(new ConflictException(EMAIL_NOT_CONFIRMED));
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.complaint.updateMany).not.toHaveBeenCalled();
    expect(mail.sendBlocked).not.toHaveBeenCalled();
  });

  it('строк попереднього блокування минув — можна заблокувати знову', async () => {
    prisma.user.findUnique.mockResolvedValue(
      target({ status: 'BLOCKED', blockedUntil: new Date(Date.now() - DAY) }),
    );
    await service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' });
    expect(prisma.user.update).toHaveBeenCalled();
  });

  it('адміністратора — 400; себе — 400 без звернення до БД', async () => {
    prisma.user.findUnique.mockResolvedValue(target({ role: 'ADMIN' }));
    await expect(
      service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' }),
    ).rejects.toThrow(new BadRequestException(CANNOT_BLOCK_ADMIN));

    prisma.$transaction.mockClear();
    await expect(
      service.blockUser('admin', 'admin', { type: 'PERMANENT', reason: 'SPAM' }),
    ).rejects.toThrow(new BadRequestException(CANNOT_BLOCK_ADMIN));
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('немає такого користувача — 404', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.blockUser('admin', 'u1', { type: 'PERMANENT', reason: 'SPAM' }),
    ).rejects.toThrow(new NotFoundException(USER_NOT_FOUND));
  });

  it('розблокування: ACTIVE і порожні поля блокування', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'USER', status: 'BLOCKED' });

    expect(await service.unblockUser('u1')).toBe(details);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: {
        status: 'ACTIVE',
        blockedUntil: null,
        blockReason: null,
        blockComment: null,
        blockedAt: null,
      },
    });
    expect(mail.sendBlocked).not.toHaveBeenCalled();
  });

  it('розблокування незаблокованого — 409; адміністратора — 404', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'USER', status: 'ACTIVE' });
    await expect(service.unblockUser('u1')).rejects.toThrow(new ConflictException(NOT_BLOCKED));

    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN', status: 'ACTIVE' });
    await expect(service.unblockUser('u1')).rejects.toThrow(new NotFoundException(USER_NOT_FOUND));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
