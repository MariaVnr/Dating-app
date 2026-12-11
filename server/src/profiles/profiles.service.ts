import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Photo } from '@prisma/client';
import {
  AGE_RANGE_MESSAGE,
  calculateAge,
  PHOTOS_MAX,
  UA_CITIES,
  type CityName,
  type CreateProfileDto,
  type InterestView,
  type PhotoView,
  type ProfileView,
  type UpdateProfileDto,
} from '@dating/shared';
import { ChatGateway } from '../chat/chat.gateway';
import { userMatchesArgs } from '../chat/chat-queries';
import { lockUser } from '../common/lock-user';
import { FileStorageService, type UploadedImage } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';

/** Текст 404, коли своєї анкети ще немає: GET /profiles/me, /me/stats, PATCH /me. */
export const PROFILE_NOT_CREATED = 'Анкету ще не створено';

/** Назва міста і його координати для Profile. Назву вже перевірила схема (z.enum), тому місто є в списку. */
function cityCoordinates(name: CityName) {
  const city = UA_CITIES.find((c) => c.name === name)!;
  return { city: city.name, latitude: city.lat, longitude: city.lng };
}

function fieldError(field: string, message: string): BadRequestException {
  return new BadRequestException({ message, errors: { [field]: [message] } });
}

/** Поля анкети, від яких залежать фільтри й оцінка рекомендацій. */
const RECOMMENDATION_FIELDS = ['city', 'goal', 'preferredGender', 'ageMin', 'ageMax'] as const;

/** Чи змінює dto (лише передані поля) щось, від чого залежить черга рекомендацій. */
function affectsRecommendations(
  current: Pick<ProfileView, (typeof RECOMMENDATION_FIELDS)[number]> & {
    interests: { interestId: number }[];
  },
  dto: UpdateProfileDto,
): boolean {
  const changed = RECOMMENDATION_FIELDS.some(
    (field) => dto[field] !== undefined && dto[field] !== current[field],
  );
  if (changed || dto.interestIds === undefined) return changed;
  // Інтереси порівнюємо як множини: порядок не важливий
  const old = new Set(current.interests.map((i) => i.interestId));
  return dto.interestIds.length !== old.size || dto.interestIds.some((id) => !old.has(id));
}

/** анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
    private readonly gateway: ChatGateway,
  ) {}

  /** Словник інтересів для вибору в анкеті: згруповано за категорією, всередині — за назвою. */
  listInterests(): Promise<InterestView[]> {
    return this.prisma.interest.findMany({
      select: { id: true, name: true, category: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  // ---------- Анкета ----------

  /** UC-15: створення анкети*/
  async createProfile(userId: string, dto: CreateProfileDto): Promise<ProfileView> {
    await this.prisma
      .$transaction(async (tx) => {
        const existing = await tx.profile.findUnique({
          where: { userId },
          select: { userId: true },
        });
        if (existing) throw new ConflictException('Анкету вже створено');

        // Фото завантажуються раніше окремими запитами (вони належать User)
        if ((await tx.photo.count({ where: { userId } })) === 0) {
          throw new BadRequestException('Додайте хоча б одне фото');
        }
        await this.assertInterestsExist(tx, dto.interestIds);

        await tx.user.update({ where: { id: userId }, data: { name: dto.name } });
        await tx.profile.create({
          data: {
            userId,
            ...cityCoordinates(dto.city),
            bio: dto.bio,
            goal: dto.goal,
            preferredGender: dto.preferredGender,
            ageMin: dto.ageMin,
            ageMax: dto.ageMax,
            // Вкладений запис: Prisma створить рядки ProfileInterest разом з Profile
            interests: { create: dto.interestIds.map((interestId) => ({ interestId })) },
          },
        });
      })
      .catch((error: unknown) => {
        // Два одночасні запити: обидва пройшли перевірку вище, другий упирається в унікальний userId
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException('Анкету вже створено');
        }
        throw error;
      });
    return this.getProfileView(userId);
  }

  /** UC-04: редагування. Змінюються лише передані поля. */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<ProfileView> {
    await this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { userId },
        select: {
          city: true,
          goal: true,
          preferredGender: true,
          ageMin: true,
          ageMax: true,
          interests: { select: { interestId: true } },
        },
      });
      if (!profile) throw new NotFoundException(PROFILE_NOT_CREATED);

      // Стара черга рахувалась за старими даними — після такої зміни її будуємо заново
      if (affectsRecommendations(profile, dto)) {
        await tx.recommendationQueueItem.deleteMany({ where: { userId } });
      }

      // Схема порівнює межі, лише якщо прийшли обидві; одну порівнюємо зі збереженою
      const ageMin = dto.ageMin ?? profile.ageMin;
      const ageMax = dto.ageMax ?? profile.ageMax;
      if (ageMin > ageMax) throw fieldError('ageMax', AGE_RANGE_MESSAGE);

      if (dto.name !== undefined) {
        await tx.user.update({ where: { id: userId }, data: { name: dto.name } });
      }

      // interestIds повністю замінює список: старі зв'язки видаляємо, нові створюємо
      if (dto.interestIds !== undefined) {
        await this.assertInterestsExist(tx, dto.interestIds);
        await tx.profileInterest.deleteMany({ where: { profileId: userId } });
        await tx.profileInterest.createMany({
          data: dto.interestIds.map((interestId) => ({ profileId: userId, interestId })),
        });
      }

      // Поле зі значенням undefined Prisma пропускає (не змінює), а null — записує.
      // Тому preferredGender: null («усі») збережеться, а не передане поле лишиться як було.
      await tx.profile.update({
        where: { userId },
        data: {
          ...(dto.city !== undefined && cityCoordinates(dto.city)),
          bio: dto.bio,
          goal: dto.goal,
          preferredGender: dto.preferredGender,
          ageMin: dto.ageMin,
          ageMax: dto.ageMax,
        },
      });
    });
    return this.getProfileView(userId);
  }

  /**
   * Анкета у форматі відповіді (ProfileView) — один запит з усіма зв'язками.
   * Нею закінчуються GET, POST і PATCH /api/profiles/me.
   */
  async getProfileView(userId: string): Promise<ProfileView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        birthDate: true,
        gender: true,
        photos: { orderBy: { position: 'asc' } },
        profile: {
          include: {
            interests: {
              include: { interest: true },
              orderBy: [{ interest: { category: 'asc' } }, { interest: { name: 'asc' } }],
            },
          },
        },
      },
    });
    if (!user?.profile) throw new NotFoundException(PROFILE_NOT_CREATED);
    const { profile } = user;

    return {
      name: user.name,
      email: user.email,
      birthDate: user.birthDate.toISOString().slice(0, 10), // «РРРР-ММ-ДД»
      age: calculateAge(user.birthDate),
      gender: user.gender,
      city: profile.city,
      bio: profile.bio,
      goal: profile.goal,
      preferredGender: profile.preferredGender,
      ageMin: profile.ageMin,
      ageMax: profile.ageMax,
      maxDistanceKm: profile.maxDistanceKm,
      interests: profile.interests.map(({ interest }) => ({
        id: interest.id,
        name: interest.name,
        category: interest.category,
      })),
      photos: user.photos.map((p) => this.toPhotoView(p)),
    };
  }

  /** Усі id мають бути в словнику: якщо знайдено менше, ніж передано, — є невідомий. */
  private async assertInterestsExist(tx: Prisma.TransactionClient, ids: number[]): Promise<void> {
    const found = await tx.interest.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw fieldError('interestIds', 'Невідомий інтерес');
  }

  // ---------- Видалення профілю ----------

  async deleteAccount(userId: string): Promise<void> {
    const { fileNames, matches } = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const photos = await tx.photo.findMany({ where: { userId }, select: { fileName: true } });
      // Пари читаємо до видалення: разом з User каскадом зникнуть і вони
      const matches = await tx.match.findMany(userMatchesArgs(userId));
      await tx.user.delete({ where: { id: userId } });
      return { fileNames: photos.map((p) => p.fileName), matches };
    });
    await Promise.all(fileNames.map((name) => this.files.remove(name)));
    // Інші вкладки цього користувача — відключити; партнерам — 'chat:deleted'
    this.gateway.userRemoved(userId, matches);
  }

  // ---------- Фото ----------

  /** Свої фото за position. Працює й до створення анкети — фото належать User. */
  async listPhotos(userId: string): Promise<PhotoView[]> {
    const photos = await this.prisma.photo.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
    });
    return photos.map((p) => this.toPhotoView(p));
  }

  /**
   * Додає фото в кінець списку
   */
  async addPhoto(userId: string, file: UploadedImage | undefined): Promise<PhotoView> {
    if (!file) throw new BadRequestException('Додайте фото');

    // Спершу файл — на диск (тут перевірка формату й розміру). Рахувати фото до цього
    // не можна: поки ми пишемо файл, паралельний запит устиг би додати своє.
    const fileName = await this.files.save(file);
    try {
      const photo = await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId); // інші запити цього користувача чекають тут
        const count = await tx.photo.count({ where: { userId } });
        if (count >= PHOTOS_MAX) {
          throw new BadRequestException(`Можна завантажити не більше ${PHOTOS_MAX} фото`);
        }
        // нове фото — останнє
        return tx.photo.create({ data: { userId, fileName, position: count } });
      });
      return this.toPhotoView(photo);
    } catch (error) {
      // Транзакція не вдалась (ліміт або помилка БД) — файл на диску нікому не потрібен
      await this.files.remove(fileName);
      throw error;
    }
  }

  /** Видаляє своє фото, решту перенумеровує 0..n-1. */
  async deletePhoto(userId: string, photoId: string): Promise<void> {
    // Перевірка «хоча б одне фото», видалення і перенумерація — в одній транзакції з блокуванням:
    // інакше два паралельні DELETE обидва побачили б 2 фото і видалили обидва
    const photo = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const own = await this.findOwnPhoto(tx, userId, photoId);

      // Поки анкети немає, можна видалити всі фото; у створеній анкеті має лишитися хоча б одне
      const count = await tx.photo.count({ where: { userId } });
      const profile = await tx.profile.findUnique({ where: { userId }, select: { userId: true } });
      if (profile && count <= 1) throw new BadRequestException('Має залишитися хоча б одне фото');

      await tx.photo.delete({ where: { id: own.id } });
      const rest = await tx.photo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
      await this.renumber(tx, rest);
      return own;
    });
    // Файл прибираємо після успішної транзакції: якщо вона впаде, фото лишиться цілим
    await this.files.remove(photo.fileName);
  }

  /** Робить фото головним (position 0); решта зсуваються, зберігаючи свій порядок. */
  async setMainPhoto(userId: string, photoId: string): Promise<PhotoView[]> {
    const photos = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId); // щоб паралельне додавання/видалення не збило позиції
      const all = await tx.photo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
      const main = all.find((p) => p.id === photoId);
      if (!main) throw new NotFoundException('Фото не знайдено');

      const ordered = [main, ...all.filter((p) => p.id !== photoId)];
      await this.renumber(tx, ordered);
      return ordered.map((p, position) => ({ ...p, position }));
    });
    return photos.map((p) => this.toPhotoView(p));
  }

  /** Фото поточного користувача або 404 — і для чужого, і для неіснуючого (не підказуємо, що id існує). */
  private async findOwnPhoto(
    tx: Prisma.TransactionClient,
    userId: string,
    photoId: string,
  ): Promise<Photo> {
    const photo = await tx.photo.findFirst({ where: { id: photoId, userId } });
    if (!photo) throw new NotFoundException('Фото не знайдено');
    return photo;
  }

  /** Записує position = індекс у масиві; оновлює лише ті фото, у яких позиція змінилась. */
  private async renumber(tx: Prisma.TransactionClient, photos: Photo[]): Promise<void> {
    for (const [index, photo] of photos.entries()) {
      if (photo.position !== index) {
        await tx.photo.update({ where: { id: photo.id }, data: { position: index } });
      }
    }
  }

  private toPhotoView(photo: Photo): PhotoView {
    return { id: photo.id, url: this.files.url(photo.fileName), position: photo.position };
  }
}
