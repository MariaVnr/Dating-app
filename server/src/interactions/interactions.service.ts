import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  calculateAge,
  SOCKET_EVENTS,
  type CreateInteractionDto,
  type InteractionResult,
  type LikeReceived,
  type MatchNewEvent,
  type ReceivedLikesResponse,
} from '@dating/shared';
import { ChatGateway } from '../chat/chat.gateway';
import { PARTNER_SELECT, toChatPartner, type PartnerRow } from '../chat/chat-queries';
import { lockUser } from '../common/lock-user';
import { FileStorageService } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileCardService } from '../recommendations/profile-card.service';
import { NO_PROFILE } from '../recommendations/recommendations.service';
import { haversineKm } from '../recommendations/scoring';

export const ALREADY_RATED = 'Ви вже оцінили цю анкету';

/** Лайк вважається новим протягом трьох діб. */
export const NEW_LIKE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Скільки спільних інтересів показувати в рядку отриманого лайку. */
const COMMON_INTERESTS_SHOWN = 2;

/** Щойно створена пара: id і обидва учасники для події 'match:new'. */
interface NewMatch {
  id: string;
  me: PartnerRow;
  target: PartnerRow;
}

/** лайки, пропуски, створення матчу (UC-07, UC-14; FR-12, FR-14, FR-15). */
@Injectable()
export class InteractionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
    private readonly cards: ProfileCardService,
    private readonly gateway: ChatGateway,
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

    let outcome: { result: InteractionResult; match?: NewMatch };
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        for (const id of [userId, toUserId].sort()) await lockUser(tx, id);

        const myProfile = await tx.profile.findUnique({
          where: { userId },
          select: { userId: true },
        });
        if (!myProfile) throw new ForbiddenException(NO_PROFILE);

        // Оцінити можна лише активного звичайного користувача з анкетою
        const target = await tx.user.findFirst({
          where: { id: toUserId, role: 'USER', status: 'ACTIVE', profile: { isNot: null } },
          select: PARTNER_SELECT,
        });
        if (!target) throw new NotFoundException('Анкету не знайдено');

        // Повторна оцінка впреться в @@unique([fromUserId, toUserId]) -> P2002 -> 409 (нижче)
        await tx.interaction.create({ data: { fromUserId: userId, toUserId, type } });
        // Оцінену анкету прибираємо з черги — /next покаже наступну
        await tx.recommendationQueueItem.deleteMany({ where: { userId, candidateId: toUserId } });

        if (type === 'SKIP') return { result: { matched: false } };

        const reverse = await tx.interaction.findUnique({
          where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: userId } },
          select: { type: true },
        });
        if (reverse?.type !== 'LIKE') return { result: { matched: false } };

        // Пара зберігається один раз: менший id — userA
        const [userAId, userBId] = userId < toUserId ? [userId, toUserId] : [toUserId, userId];
        const { count } = await tx.match.createMany({
          data: [{ userAId, userBId }],
          skipDuplicates: true,
        });
        if (count === 0) return { result: { matched: false } };

        const match = await tx.match.findUniqueOrThrow({
          where: { userAId_userBId: { userAId, userBId } },
          select: { id: true },
        });
        // Мої дані — для події 'match:new' співрозмовнику (там співрозмовник — я)
        const me = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          select: PARTNER_SELECT,
        });
        const photo = target.photos[0];
        return {
          result: {
            matched: true,
            matchId: match.id,
            user: {
              id: target.id,
              name: target.name,
              photoUrl: photo ? this.files.url(photo.fileName) : null,
            },
          },
          match: { id: match.id, me, target },
        };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(ALREADY_RATED);
      }
      throw error;
    }

    // FR-14: про нову пару повідомляємо обох — уже після транзакції, коли пару збережено
    if (outcome.match) this.notifyMatch(outcome.match);
    return outcome.result;
  }

  /** 'match:new' обом учасникам; кожен отримує дані іншого як співрозмовника. */
  private notifyMatch({ id, me, target }: NewMatch) {
    const partner = (row: PartnerRow) =>
      toChatPartner(row, (f) => this.files.url(f), this.gateway.isOnline(row.id));
    const toMe: MatchNewEvent = { matchId: id, partner: partner(target), byMe: true };
    const toTarget: MatchNewEvent = { matchId: id, partner: partner(me), byMe: false };
    this.gateway.emitToUser(me.id, SOCKET_EVENTS.MATCH_NEW, toMe);
    this.gateway.emitToUser(target.id, SOCKET_EVENTS.MATCH_NEW, toTarget);
  }

  /**
   * UC-14: ті, хто поставив мені LIKE, а я їх ще не оцінив(-ла).
   * Після лайку у відповідь людина переходить у пари, після пропуску — зникає зі списку.
   * Сортування: за matchPercent (спадання), за однакового — новіші лайки вище.
   */
  async received(userId: string): Promise<ReceivedLikesResponse> {
    const viewer = await this.cards.viewer(userId); // немає анкети — 403

    const likes = await this.prisma.interaction.findMany({
      where: {
        toUserId: userId,
        type: 'LIKE',
        fromUser: {
          role: 'USER',
          status: 'ACTIVE', // заблоковані й непідтверджені не показуються
          profile: { isNot: null },
          // я цю людину ще не оцінював(-ла): немає оцінки від мене до неї
          interactionsReceived: { none: { fromUserId: userId } },
        },
      },
      select: {
        createdAt: true,
        fromUser: {
          select: {
            id: true,
            name: true,
            birthDate: true,
            lastActiveAt: true,
            profile: {
              select: {
                city: true,
                latitude: true,
                longitude: true,
                goal: true,
                createdAt: true,
                interests: { select: { interest: { select: { id: true, name: true } } } },
              },
            },
            photos: { orderBy: { position: 'asc' }, take: 1, select: { fileName: true } },
          },
        },
      },
    });

    const now = new Date();
    const mine = new Set(viewer.interestIds);
    const items: LikeReceived[] = [];
    for (const { createdAt: likedAt, fromUser: u } of likes) {
      const p = u.profile;
      if (!p) continue; // відфільтровано в where; перевірка — для типу TypeScript
      const age = calculateAge(u.birthDate);
      const distanceKm = haversineKm(
        { lat: viewer.latitude, lng: viewer.longitude },
        { lat: p.latitude, lng: p.longitude },
      );
      const interests = p.interests.map((i) => i.interest);
      const s = this.cards.matchScore(
        viewer,
        {
          age,
          distanceKm,
          goal: p.goal,
          interestIds: interests.map((i) => i.id),
          lastActiveAt: u.lastActiveAt,
          createdAt: p.createdAt,
        },
        now,
      );
      const photo = u.photos[0];
      items.push({
        userId: u.id,
        name: u.name,
        age,
        city: p.city,
        distanceKm: Math.round(distanceKm),
        matchPercent: Math.round(Math.min(s, 1) * 100),
        photoUrl: photo ? this.files.url(photo.fileName) : null,
        commonInterests: interests
          .filter((i) => mine.has(i.id))
          .slice(0, COMMON_INTERESTS_SHOWN)
          .map((i) => i.name),
        likedAt: likedAt.toISOString(),
        isNew: now.getTime() - likedAt.getTime() < NEW_LIKE_DAYS * DAY_MS,
      });
    }

    items.sort((a, b) => b.matchPercent - a.matchPercent || b.likedAt.localeCompare(a.likedAt));
    return { items, total: items.length, newCount: items.filter((i) => i.isNew).length };
  }
}
