import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { FileStorageService, UploadedImage } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ProfilesService } from './profiles.service';

// Замість справжніх Prisma і FileStorageService — об'єкти з jest.fn()
const prisma = {
  interest: { findMany: jest.fn() },
  profile: { findUnique: jest.fn() },
  photo: {
    count: jest.fn(),
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
  },
  // Транзакція в тестах просто викликає функцію з тим самим «клієнтом»
  $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>): Promise<unknown> => fn(prisma)),
};
const files = { save: jest.fn(), remove: jest.fn(), url: (name: string) => `/uploads/${name}` };
const service = new ProfilesService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
);

const photo = (id: string, position: number) => ({
  id,
  userId: 'u1',
  fileName: `${id}.jpg`,
  position,
  createdAt: new Date(),
});
const image: UploadedImage = { buffer: Buffer.from(''), mimetype: 'image/jpeg', size: 100 };

beforeEach(() => {
  jest.clearAllMocks(); // clear, а не reset: реалізація $transaction має лишитись
});

describe('ProfilesService.listInterests', () => {
  it('повертає інтереси, відсортовані за категорією, потім за назвою', async () => {
    const rows = [{ id: 1, name: 'Кіно', category: 'Мистецтво' }];
    prisma.interest.findMany.mockResolvedValue(rows);

    await expect(service.listInterests()).resolves.toEqual(rows);
    expect(prisma.interest.findMany).toHaveBeenCalledWith({
      select: { id: true, name: true, category: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  });
});

describe('ProfilesService.addPhoto', () => {
  it('без файлу — 400', async () => {
    await expect(service.addPhoto('u1', undefined)).rejects.toThrow(BadRequestException);
  });

  it('вже 6 фото — 400, файл навіть не зберігається', async () => {
    prisma.photo.count.mockResolvedValue(6);

    await expect(service.addPhoto('u1', image)).rejects.toThrow(
      'Можна завантажити не більше 6 фото',
    );
    expect(files.save).not.toHaveBeenCalled();
  });

  it('нове фото отримує position = кількість наявних', async () => {
    prisma.photo.count.mockResolvedValue(2);
    files.save.mockResolvedValue('new.jpg');
    prisma.photo.create.mockResolvedValue({ ...photo('p3', 2), fileName: 'new.jpg' });

    const result = await service.addPhoto('u1', image);

    expect(prisma.photo.create).toHaveBeenCalledWith({
      data: { userId: 'u1', fileName: 'new.jpg', position: 2 },
    });
    expect(result).toEqual({ id: 'p3', url: '/uploads/new.jpg', position: 2 });
  });

  it('помилка БД — збережений файл видаляється', async () => {
    prisma.photo.count.mockResolvedValue(0);
    files.save.mockResolvedValue('new.jpg');
    prisma.photo.create.mockRejectedValue(new Error('db'));

    await expect(service.addPhoto('u1', image)).rejects.toThrow('db');
    expect(files.remove).toHaveBeenCalledWith('new.jpg');
  });
});

describe('ProfilesService.deletePhoto', () => {
  it('чуже або неіснуюче фото — 404', async () => {
    prisma.photo.findFirst.mockResolvedValue(null);

    await expect(service.deletePhoto('u1', 'x')).rejects.toThrow(NotFoundException);
    expect(prisma.photo.findFirst).toHaveBeenCalledWith({ where: { id: 'x', userId: 'u1' } });
  });

  it('анкета є і це останнє фото — 400', async () => {
    prisma.photo.findFirst.mockResolvedValue(photo('p1', 0));
    prisma.photo.count.mockResolvedValue(1);
    prisma.profile.findUnique.mockResolvedValue({ userId: 'u1' });

    await expect(service.deletePhoto('u1', 'p1')).rejects.toThrow(
      'Має залишитися хоча б одне фото',
    );
    expect(prisma.photo.delete).not.toHaveBeenCalled();
  });

  it('анкети ще немає — останнє фото видалити можна', async () => {
    prisma.photo.findFirst.mockResolvedValue(photo('p1', 0));
    prisma.photo.count.mockResolvedValue(1);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.photo.findMany.mockResolvedValue([]);

    await service.deletePhoto('u1', 'p1');
    expect(prisma.photo.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
  });

  it('перенумеровує решту 0..n-1 і видаляє файл з диска', async () => {
    prisma.photo.findFirst.mockResolvedValue(photo('p1', 0));
    prisma.photo.count.mockResolvedValue(3);
    prisma.profile.findUnique.mockResolvedValue({ userId: 'u1' });
    prisma.photo.findMany.mockResolvedValue([photo('p2', 1), photo('p3', 2)]); // після видалення p1

    await service.deletePhoto('u1', 'p1');

    expect(prisma.photo.update.mock.calls).toEqual([
      [{ where: { id: 'p2' }, data: { position: 0 } }],
      [{ where: { id: 'p3' }, data: { position: 1 } }],
    ]);
    expect(files.remove).toHaveBeenCalledWith('p1.jpg');
  });
});

describe('ProfilesService.setMainPhoto', () => {
  it('вибране фото стає першим, решта зберігають порядок', async () => {
    prisma.photo.findMany.mockResolvedValue([photo('a', 0), photo('b', 1), photo('c', 2)]);

    const result = await service.setMainPhoto('u1', 'c');

    expect(result.map((p) => [p.id, p.position])).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2],
    ]);
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('чуже або неіснуюче фото — 404, нічого не змінюється', async () => {
    prisma.photo.findMany.mockResolvedValue([photo('a', 0)]);

    await expect(service.setMainPhoto('u1', 'x')).rejects.toThrow(NotFoundException);
    expect(prisma.photo.update).not.toHaveBeenCalled();
  });
});
