import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  COMPLAINT_COMMENT_REQUIRED,
  createComplaintSchema,
  type CreateComplaintDto,
} from '@dating/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { NO_PROFILE, PROFILE_NOT_FOUND } from '../recommendations/profile-card.service';
import { ALREADY_COMPLAINED, ComplaintsService, OWN_COMPLAINT } from './complaints.service';

const prisma = {
  profile: { findUnique: jest.fn() },
  user: { findFirst: jest.fn() },
  complaint: { findFirst: jest.fn(), create: jest.fn() },
  interaction: { findUnique: jest.fn(), create: jest.fn() },
  recommendationQueueItem: { deleteMany: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(), // lockUser
};
const service = new ComplaintsService(prisma as unknown as PrismaService);

const ME = 'bbb';
const TARGET = 'aaa';
const dto: CreateComplaintDto = { targetId: TARGET, reason: 'SPAM', comment: 'Реклама в описі' };

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
  prisma.profile.findUnique.mockResolvedValue({ userId: ME });
  prisma.user.findFirst.mockResolvedValue({ id: TARGET });
  prisma.complaint.findFirst.mockResolvedValue(null);
  prisma.interaction.findUnique.mockResolvedValue(null);
  prisma.complaint.create.mockResolvedValue({ id: 'c1' });
});

describe('ComplaintsService.create (FR-17)', () => {
  it('анкету ще не оцінено: скарга + SKIP + прибрати з черги', async () => {
    expect(await service.create(ME, dto)).toEqual({ id: 'c1' });

    expect(prisma.complaint.create).toHaveBeenCalledWith({
      data: { reporterId: ME, targetId: TARGET, reason: 'SPAM', comment: 'Реклама в описі' },
      select: { id: true },
    });
    expect(prisma.interaction.create).toHaveBeenCalledWith({
      data: { fromUserId: ME, toUserId: TARGET, type: 'SKIP' },
    });
    expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: ME, candidateId: TARGET },
    });
  });

  it('анкету вже оцінено (напр., лайк) — оцінка лишається, нової не створюємо', async () => {
    prisma.interaction.findUnique.mockResolvedValue({ type: 'LIKE' });

    expect(await service.create(ME, dto)).toEqual({ id: 'c1' });
    expect(prisma.interaction.create).not.toHaveBeenCalled();
    expect(prisma.recommendationQueueItem.deleteMany).not.toHaveBeenCalled();
  });

  it('без коментаря — comment: null', async () => {
    await service.create(ME, { targetId: TARGET, reason: 'FAKE_PROFILE' });
    expect(prisma.complaint.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ comment: null }) }),
    );
  });

  it('блокує обидва рядки User за id до будь-яких читань', async () => {
    await service.create(ME, dto);
    expect(prisma.$queryRaw.mock.calls.map((call: unknown[]) => call[1])).toEqual([TARGET, ME]);
    expect(prisma.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      prisma.profile.findUnique.mock.invocationCallOrder[0],
    );
  });

  it('сам на себе — 400, у БД не звертається', async () => {
    await expect(service.create(ME, { ...dto, targetId: ME })).rejects.toThrow(
      new BadRequestException(OWN_COMPLAINT),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('у автора немає анкети — 403', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.create(ME, dto)).rejects.toThrow(new ForbiddenException(NO_PROFILE));
  });

  it('немає активного користувача з анкетою — 404', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.create(ME, dto)).rejects.toThrow(new NotFoundException(PROFILE_NOT_FOUND));
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: TARGET, role: 'USER', status: 'ACTIVE', profile: { isNot: null } },
      }),
    );
    expect(prisma.complaint.create).not.toHaveBeenCalled();
  });

  it('є нерозглянута скарга на цю анкету — 409, нічого не пишеться', async () => {
    prisma.complaint.findFirst.mockResolvedValue({ id: 'old' });

    await expect(service.create(ME, dto)).rejects.toThrow(
      new ConflictException(ALREADY_COMPLAINED),
    );
    // шукаємо лише PENDING: після розгляду (RESOLVED/REJECTED) можна скаржитися знову
    expect(prisma.complaint.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { reporterId: ME, targetId: TARGET, status: 'PENDING' } }),
    );
    expect(prisma.complaint.create).not.toHaveBeenCalled();
    expect(prisma.interaction.create).not.toHaveBeenCalled();
  });
});

describe('createComplaintSchema', () => {
  const uuid = '6fe89423-98d8-454a-89f8-0ba1b9d13e30';
  const errors = (value: unknown) => {
    const r = createComplaintSchema.safeParse(value);
    return r.success ? {} : r.error.flatten().fieldErrors;
  };

  it('коментар обрізається; для звичайної причини необов’язковий', () => {
    expect(
      createComplaintSchema.parse({ targetId: uuid, reason: 'SPAM', comment: '  так  ' }),
    ).toEqual({ targetId: uuid, reason: 'SPAM', comment: 'так' });
    expect(errors({ targetId: uuid, reason: 'FAKE_PROFILE' })).toEqual({});
  });

  it.each([undefined, '', '   '])('«Інше» з коментарем %p — помилка', (comment) => {
    expect(errors({ targetId: uuid, reason: 'OTHER', comment }).comment).toEqual([
      COMPLAINT_COMMENT_REQUIRED,
    ]);
  });

  it('«Інше» з поясненням — достатньо', () => {
    expect(errors({ targetId: uuid, reason: 'OTHER', comment: 'Просить гроші' })).toEqual({});
  });

  it('коментар довший за 500 символів, невідома причина, не-uuid — помилки', () => {
    const e = errors({ targetId: 'abc', reason: 'BORING', comment: 'а'.repeat(501) });
    expect(Object.keys(e).sort()).toEqual(['comment', 'reason', 'targetId']);
  });
});
