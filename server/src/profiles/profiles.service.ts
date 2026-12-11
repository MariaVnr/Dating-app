import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Photo, Prisma } from '@prisma/client';
import { PHOTOS_MAX, type InterestView, type PhotoView } from '@dating/shared';
import { FileStorageService, type UploadedImage } from '../files/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';

/** анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorageService,
  ) {}

  /** Словник інтересів для вибору в анкеті: згруповано за категорією, всередині — за назвою. */
  listInterests(): Promise<InterestView[]> {
    return this.prisma.interest.findMany({
      select: { id: true, name: true, category: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  // ---------- Фото (FR-24: від 1 до 6) ----------

  /**
   * Додає фото в кінець списку
   */
  async addPhoto(userId: string, file: UploadedImage | undefined): Promise<PhotoView> {
    if (!file) throw new BadRequestException('Додайте фото');

    // Ліміт перевіряємо до запису на диск, щоб не зберігати зайвий файл
    const count = await this.prisma.photo.count({ where: { userId } });
    if (count >= PHOTOS_MAX) {
      throw new BadRequestException(`Можна завантажити не більше ${PHOTOS_MAX} фото`);
    }

    const fileName = await this.files.save(file); // тут перевірка JPEG/PNG і розміру
    try {
      const photo = await this.prisma.photo.create({
        data: { userId, fileName, position: count }, // нове фото — останнє
      });
      return this.toPhotoView(photo);
    } catch (error) {
      await this.files.remove(fileName); // запис у БД не вдався — файл на диску не потрібен
      throw error;
    }
  }

  /** Видаляє своє фото, решту перенумеровує 0..n-1. */
  async deletePhoto(userId: string, photoId: string): Promise<void> {
    const photo = await this.findOwnPhoto(userId, photoId);

    // Поки анкети немає, можна видалити всі фото; у створеній анкеті має лишитися хоча б одне
    const [count, profile] = await Promise.all([
      this.prisma.photo.count({ where: { userId } }),
      this.prisma.profile.findUnique({ where: { userId }, select: { userId: true } }),
    ]);
    if (profile && count <= 1) throw new BadRequestException('Має залишитися хоча б одне фото');

    // Видалення і перенумерація — разом: або все, або нічого
    await this.prisma.$transaction(async (tx) => {
      await tx.photo.delete({ where: { id: photo.id } });
      const rest = await tx.photo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
      await this.renumber(tx, rest);
    });
    // Файл прибираємо після успішної транзакції: якщо вона впаде, фото лишиться цілим
    await this.files.remove(photo.fileName);
  }

  /** Робить фото головним (position 0); решта зсуваються, зберігаючи свій порядок. */
  async setMainPhoto(userId: string, photoId: string): Promise<PhotoView[]> {
    const photos = await this.prisma.$transaction(async (tx) => {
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
  private async findOwnPhoto(userId: string, photoId: string): Promise<Photo> {
    const photo = await this.prisma.photo.findFirst({ where: { id: photoId, userId } });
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
