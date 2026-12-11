import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  BLOCK_REASON_LABELS,
  calculateAge,
  PAGE_SIZE,
  type AdminComplaintDetails,
  type AdminComplaintRow,
  type AdminComplaintsPage,
  type AdminComplaintsQuery,
  type AdminUserDetails,
  type AdminUserRow,
  type AdminUsersQuery,
  type BlockUserDto,
  type Paged,
} from '@dating/shared';
import {
  blockInfoFor,
  isBlockExpired,
  releaseExpiredBlocks,
  UNBLOCKED_DATA,
} from '../common/blocking';
import { ChatGateway } from '../chat/chat.gateway';
import { userMatchesArgs } from '../chat/chat-queries';
import { lockUser } from '../common/lock-user';
import { FileStorageService } from '../files/file-storage.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

export const USER_NOT_FOUND = 'Користувача не знайдено';
export const COMPLAINT_NOT_FOUND = 'Скаргу не знайдено';
export const ALREADY_REVIEWED = 'Скаргу вже розглянуто';
export const CANNOT_BLOCK_ADMIN = 'Не можна заблокувати адміністратора';
export const ALREADY_BLOCKED = 'Акаунт уже заблоковано';
export const EMAIL_NOT_CONFIRMED = 'Користувач ще не підтвердив email';
export const NOT_BLOCKED = 'Акаунт не заблоковано';

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Пошук без урахування регістру (ILIKE) за ім'ям або email. */
export const nameOrEmail = (q: string): Prisma.UserWhereInput => ({
  OR: [
    { name: { contains: q, mode: 'insensitive' } },
    { email: { contains: q, mode: 'insensitive' } },
  ],
});

/** Поля User для рядка списку: головне фото і кількість скарг на нього. */
const USER_ROW_SELECT = {
  id: true,
  name: true,
  birthDate: true,
  email: true,
  createdAt: true,
  status: true,
  blockedUntil: true,
  photos: { orderBy: { position: 'asc' }, take: 1, select: { fileName: true } },
  _count: { select: { complaintsReceived: true } },
} satisfies Prisma.UserSelect;

type UserRowData = Prisma.UserGetPayload<{ select: typeof USER_ROW_SELECT }>;

/** Поля Complaint для рядка списку скарг. */
const COMPLAINT_ROW_SELECT = {
  id: true,
  createdAt: true,
  reason: true,
  status: true,
  target: {
    select: {
      id: true,
      name: true,
      birthDate: true,
      status: true,
      photos: { orderBy: { position: 'asc' }, take: 1, select: { fileName: true } },
      _count: { select: { complaintsReceived: true } },
    },
  },
  reporter: { select: { id: true, name: true } },
} satisfies Prisma.ComplaintSelect;

type ComplaintRowData = Prisma.ComplaintGetPayload<{ select: typeof COMPLAINT_ROW_SELECT }>;

/** розгляд скарг, список користувачів, блокування (UC-11, UC-12, UC-18; FR-18, FR-19, FR-25). */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
    private readonly mail: MailService,
    private readonly gateway: ChatGateway,
  ) {}

  // ---------- Користувачі (UC-18) ----------

  /** GET /admin/users: звичайні користувачі з пошуком і фільтрами, новіші вище. */
  async listUsers(query: AdminUsersQuery): Promise<Paged<AdminUserRow>> {
    await releaseExpiredBlocks(this.prisma); // щоб статуси в списку були актуальні

    const where: Prisma.UserWhereInput = { role: 'USER' };
    if (query.status !== 'ALL') where.status = query.status;
    if (query.q) Object.assign(where, nameOrEmail(query.q));
    if (query.minComplaints) {
      // Фільтр за кількістю пов'язаних рядків Prisma у where не підтримує — тому спершу
      // groupBy рахує скарги (_count) для кожного targetId, а having лишає тих, у кого їх досить
      const groups = await this.prisma.complaint.groupBy({
        by: ['targetId'],
        having: { targetId: { _count: { gte: query.minComplaints } } },
      });
      where.id = { in: groups.map((g) => g.targetId) };
    }

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_ROW_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items: rows.map((u) => this.toUserRow(u)),
      total,
      page: query.page,
      pageSize: PAGE_SIZE,
    };
  }

  /** GET /admin/users/:id: картка користувача з анкетою, блокуванням і скаргами на нього. */
  async getUser(id: string): Promise<AdminUserDetails> {
    await releaseExpiredBlocks(this.prisma);

    const user = await this.prisma.user.findFirst({
      // Адміністратора в розділі користувачів немає — для нього теж 404
      where: { id, role: 'USER' },
      select: {
        ...USER_ROW_SELECT,
        gender: true,
        blockReason: true,
        blockComment: true,
        profile: {
          select: {
            city: true,
            goal: true,
            bio: true,
            interests: { select: { interest: { select: { name: true } } } },
          },
        },
        // Для картки потрібні всі фото, а не лише головне
        photos: { orderBy: { position: 'asc' }, select: { id: true, fileName: true } },
        complaintsReceived: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            createdAt: true,
            reason: true,
            status: true,
            comment: true,
            reporter: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException(USER_NOT_FOUND);

    const photos = user.photos.map((p) => ({ id: p.id, url: this.files.url(p.fileName) }));
    return {
      ...this.toUserRow(user),
      birthDate: user.birthDate.toISOString(),
      gender: user.gender,
      profile: user.profile && {
        city: user.profile.city,
        goal: user.profile.goal,
        bio: user.profile.bio,
        interests: user.profile.interests.map((i) => i.interest.name),
        photos,
      },
      block: user.status === 'BLOCKED' ? await blockInfoFor(this.prisma, user) : null,
      complaintsList: user.complaintsReceived.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  }

  // ---------- Блокування (UC-12) ----------

  async blockUser(adminId: string, userId: string, dto: BlockUserDto): Promise<AdminUserDetails> {
    if (userId === adminId) throw new BadRequestException(CANNOT_BLOCK_ADMIN);
    const now = new Date();
    const until = dto.type === 'TEMPORARY' ? new Date(now.getTime() + dto.days! * DAY_MS) : null;

    const target = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, email: true, status: true, blockedUntil: true },
      });
      if (!user) throw new NotFoundException(USER_NOT_FOUND);
      if (user.role === 'ADMIN') throw new BadRequestException(CANNOT_BLOCK_ADMIN);
      // Прострочене блокування — вже не блокування, його можна замінити новим
      if (user.status === 'BLOCKED' && !isBlockExpired(user, now)) {
        throw new ConflictException(ALREADY_BLOCKED);
      }
      // Розблокування ставить ACTIVE — непідтверджений став би активним без коду з пошти
      if (user.status === 'PENDING') throw new ConflictException(EMAIL_NOT_CONFIRMED);

      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'BLOCKED',
          blockedAt: now,
          blockedUntil: until,
          blockReason: dto.reason,
          blockComment: dto.comment || null,
        },
      });
      // Рішення ухвалено: усі нові скарги на нього закриваються як обґрунтовані
      await tx.complaint.updateMany({
        where: { targetId: userId, status: 'PENDING' },
        data: { status: 'RESOLVED', resolvedAt: now },
      });
      // Більше не показуємо його в рекомендаціях інших
      await tx.recommendationQueueItem.deleteMany({ where: { candidateId: userId } });
      // Його пари — щоб після транзакції прибрати ці чати в партнерів
      const matches = await tx.match.findMany(userMatchesArgs(userId));
      return { ...user, matches };
    });

    // Сокети заблокованого — розірвати; партнерам — 'chat:deleted'
    // (у списках чатів він і так зникне: фільтр співрозмовника ACTIVE)
    this.gateway.userRemoved(userId, target.matches);

    try {
      await this.mail.sendBlocked(target.email, {
        reason: BLOCK_REASON_LABELS[dto.reason],
        until,
        comment: dto.comment || null,
      });
    } catch (error) {
      this.logger.warn(
        `Не вдалося надіслати лист про блокування на ${target.email}: ${String(error)}`,
      );
    }
    return this.getUser(userId);
  }

  /** POST /admin/users/:id/unblock: лише заблокованого; лист не надсилається. */
  async unblockUser(userId: string): Promise<AdminUserDetails> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, status: true },
      });
      if (!user || user.role !== 'USER') throw new NotFoundException(USER_NOT_FOUND);
      if (user.status !== 'BLOCKED') throw new ConflictException(NOT_BLOCKED);
      await tx.user.update({ where: { id: userId }, data: UNBLOCKED_DATA });
    });
    return this.getUser(userId);
  }

  // ---------- Скарги (UC-11) ----------

  /** GET /admin/complaints: скарги з фільтрами (новіші вище) і лічильники для панелі. */
  async listComplaints(query: AdminComplaintsQuery): Promise<AdminComplaintsPage> {
    await releaseExpiredBlocks(this.prisma); // статус цілі показується в рядку

    const where: Prisma.ComplaintWhereInput = {};
    if (query.status === 'PENDING') where.status = 'PENDING';
    // «Закрита» — розглянута будь-яким рішенням
    if (query.status === 'CLOSED') where.status = { in: ['RESOLVED', 'REJECTED'] };
    if (query.reason) where.reason = query.reason;
    if (query.q) where.target = nameOrEmail(query.q);

    const [rows, total, stats] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        select: COMPLAINT_ROW_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.complaint.count({ where }),
      this.complaintsStats(),
    ]);
    return {
      items: rows.map((c) => this.toComplaintRow(c)),
      total,
      page: query.page,
      pageSize: PAGE_SIZE,
      stats,
    };
  }

  /** GET /admin/complaints/:id: скарга з коментарем і іншими скаргами на ту саму людину. */
  async getComplaint(id: string): Promise<AdminComplaintDetails> {
    await releaseExpiredBlocks(this.prisma);

    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      select: {
        ...COMPLAINT_ROW_SELECT,
        comment: true,
        resolvedAt: true,
        target: { select: { ...COMPLAINT_ROW_SELECT.target.select, email: true, createdAt: true } },
      },
    });
    if (!complaint) throw new NotFoundException(COMPLAINT_NOT_FOUND);

    const others = await this.prisma.complaint.findMany({
      where: { targetId: complaint.target.id, id: { not: id } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, reason: true, status: true },
    });
    const row = this.toComplaintRow(complaint);
    return {
      ...row,
      comment: complaint.comment,
      resolvedAt: complaint.resolvedAt?.toISOString() ?? null,
      target: {
        ...row.target,
        email: complaint.target.email,
        createdAt: complaint.target.createdAt.toISOString(),
      },
      otherComplaints: others.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
    };
  }

  /**
   * POST /admin/complaints/:id/reject: відхилити скаргу (порушення немає).
   * Рядок цілі блокується, як і при блокуванні акаунта: якщо інший адміністратор одночасно
   * блокує цю людину (і закриває її скарги як RESOLVED), рішення застосуються по черзі.
   */
  rejectComplaint(id: string): Promise<{ status: 'REJECTED' }> {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.complaint.findUnique({ where: { id }, select: { targetId: true } });
      if (!found) throw new NotFoundException(COMPLAINT_NOT_FOUND);
      await lockUser(tx, found.targetId);

      // Статус читаємо вже після блокування — він міг змінитися, поки ми чекали
      const { status } = await tx.complaint.findUniqueOrThrow({
        where: { id },
        select: { status: true },
      });
      if (status !== 'PENDING') throw new ConflictException(ALREADY_REVIEWED);

      await tx.complaint.update({
        where: { id },
        data: { status: 'REJECTED', resolvedAt: new Date() },
      });
      return { status: 'REJECTED' as const };
    });
  }

  /** GET /admin/stats/pending: лише кількість нових скарг — для бейджа в меню. */
  async pendingCount(): Promise<{ pending: number }> {
    return { pending: await this.prisma.complaint.count({ where: { status: 'PENDING' } }) };
  }

  private async complaintsStats() {
    const [pending, closedThisWeek, all, blockedAccounts] = await Promise.all([
      this.prisma.complaint.count({ where: { status: 'PENDING' } }),
      this.prisma.complaint.count({
        where: { resolvedAt: { gte: new Date(Date.now() - WEEK_MS) } },
      }),
      this.prisma.complaint.count(), // для вкладки «Усі · N»
      this.prisma.user.count({ where: { role: 'USER', status: 'BLOCKED' } }),
    ]);
    return { all, pending, closedThisWeek, blockedAccounts };
  }

  private toComplaintRow(c: ComplaintRowData): AdminComplaintRow {
    const photo = c.target.photos[0];
    return {
      id: c.id,
      createdAt: c.createdAt.toISOString(),
      reason: c.reason,
      status: c.status,
      target: {
        id: c.target.id,
        name: c.target.name,
        age: calculateAge(c.target.birthDate),
        photoUrl: photo ? this.files.url(photo.fileName) : null,
        status: c.target.status,
        complaints: c.target._count.complaintsReceived,
      },
      reporter: c.reporter,
    };
  }

  private toUserRow(u: UserRowData): AdminUserRow {
    const photo = u.photos[0];
    return {
      id: u.id,
      name: u.name,
      age: calculateAge(u.birthDate),
      email: u.email,
      createdAt: u.createdAt.toISOString(),
      status: u.status,
      blockedUntil: u.blockedUntil?.toISOString() ?? null,
      complaints: u._count.complaintsReceived,
      photoUrl: photo ? this.files.url(photo.fileName) : null,
    };
  }
}
