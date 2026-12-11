import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AGE_RANGE_MESSAGE } from '@dating/shared';
import type { ChatGateway } from '../chat/chat.gateway';
import type { FileStorageService, UploadedImage } from '../files/file-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ProfilesService } from './profiles.service';

// Замість справжніх Prisma і FileStorageService — об'єкти з jest.fn()
const prisma = {
  interest: { findMany: jest.fn(), count: jest.fn() },
  user: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  profile: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  profileInterest: { deleteMany: jest.fn(), createMany: jest.fn() },
  recommendationQueueItem: { deleteMany: jest.fn() },
  match: { findMany: jest.fn() },
  photo: {
    count: jest.fn(),
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(), // SELECT ... FOR UPDATE — блокування рядка User
};

/** Текст SQL, переданого в $queryRaw: шаблонний рядок приходить масивом частин без параметрів. */
const lockSql = () => (prisma.$queryRaw.mock.calls[0]?.[0] as string[] | undefined)?.join('?');
/** Блокування — найперший запит у транзакції (до count, findMany тощо). */
function expectLockedFirst(other: jest.Mock) {
  expect(lockSql()).toBe('SELECT id FROM "User" WHERE id = ? FOR UPDATE');
  expect(prisma.$queryRaw.mock.calls[0][1]).toBe('u1'); // userId — параметр, а не частина тексту
  expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
    other.mock.invocationCallOrder[0],
  );
}
const files = { save: jest.fn(), remove: jest.fn(), url: (name: string) => `/uploads/${name}` };
const gateway = { userRemoved: jest.fn() };
const service = new ProfilesService(
  prisma as unknown as PrismaService,
  files as unknown as FileStorageService,
  gateway as unknown as ChatGateway,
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
  // reset прибирає і виклики, і задані в попередньому тесті значення — тести не залежать від порядку
  jest.resetAllMocks();
  // Транзакція в тестах просто викликає функцію з тим самим «клієнтом»
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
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

  it('файл не пройшов перевірку формату — до БД не доходимо', async () => {
    files.save.mockRejectedValue(
      new BadRequestException('Дозволені лише фото у форматі JPEG або PNG'),
    );

    await expect(service.addPhoto('u1', image)).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('7-ме фото (вже є 6) — 400, збережений файл видаляється', async () => {
    files.save.mockResolvedValue('new.jpg');
    prisma.photo.count.mockResolvedValue(6);

    await expect(service.addPhoto('u1', image)).rejects.toThrow(
      'Можна завантажити не більше 6 фото',
    );
    expect(prisma.photo.create).not.toHaveBeenCalled();
    expect(files.remove).toHaveBeenCalledWith('new.jpg');
  });

  it('у транзакції: блокування User → count → create з position = count', async () => {
    prisma.photo.count.mockResolvedValue(2);
    files.save.mockResolvedValue('new.jpg');
    prisma.photo.create.mockResolvedValue({ ...photo('p3', 2), fileName: 'new.jpg' });

    const result = await service.addPhoto('u1', image);

    expectLockedFirst(prisma.photo.count);
    expect(prisma.photo.create).toHaveBeenCalledWith({
      data: { userId: 'u1', fileName: 'new.jpg', position: 2 },
    });
    expect(result).toEqual({ id: 'p3', url: '/uploads/new.jpg', position: 2 });
    expect(files.remove).not.toHaveBeenCalled();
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
    // перевірка — всередині транзакції з блокуванням, а не до неї
    expectLockedFirst(prisma.photo.count);
    expect(prisma.photo.delete).not.toHaveBeenCalled();
    expect(files.remove).not.toHaveBeenCalled();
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

    expectLockedFirst(prisma.photo.findFirst);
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
    expectLockedFirst(prisma.photo.findMany);
  });

  it('чуже або неіснуюче фото — 404, нічого не змінюється', async () => {
    prisma.photo.findMany.mockResolvedValue([photo('a', 0)]);

    await expect(service.setMainPhoto('u1', 'x')).rejects.toThrow(NotFoundException);
    expect(prisma.photo.update).not.toHaveBeenCalled();
  });
});

// ---------- Анкета ----------

const userRow = () => ({
  name: 'Марія',
  email: 'm@mail.com',
  birthDate: new Date('2000-05-10'),
  gender: 'FEMALE',
  photos: [photo('p1', 0)],
  profile: {
    userId: 'u1',
    city: 'Львів',
    latitude: 49.8397,
    longitude: 24.0297,
    bio: '',
    goal: 'FRIENDSHIP',
    preferredGender: null,
    ageMin: 20,
    ageMax: 30,
    maxDistanceKm: 50,
    interests: [{ interest: { id: 1, name: 'Кіно', category: 'Мистецтво' } }],
  },
});

const createDto = {
  name: 'Марія',
  city: 'Львів' as const,
  bio: 'Привіт',
  goal: 'FRIENDSHIP' as const,
  interestIds: [1, 2, 3],
  preferredGender: null,
  ageMin: 20,
  ageMax: 30,
};

describe('ProfilesService.getProfileView', () => {
  it('збирає ProfileView: дата «РРРР-ММ-ДД», вік, інтереси, фото з url', async () => {
    prisma.user.findUnique.mockResolvedValue(userRow());

    const view = await service.getProfileView('u1');

    expect(view).toMatchObject({
      name: 'Марія',
      email: 'm@mail.com',
      birthDate: '2000-05-10',
      gender: 'FEMALE',
      city: 'Львів',
      maxDistanceKm: 50,
      interests: [{ id: 1, name: 'Кіно', category: 'Мистецтво' }],
      photos: [{ id: 'p1', url: '/uploads/p1.jpg', position: 0 }],
    });
    expect(view.age).toBeGreaterThanOrEqual(26);
    expect(view).not.toHaveProperty('latitude'); // координати клієнту не потрібні
  });

  it('анкети немає — 404', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...userRow(), profile: null });
    await expect(service.getProfileView('u1')).rejects.toThrow('Анкету ще не створено');
  });
});

describe('ProfilesService.createProfile', () => {
  /** Успішний сценарій; окремі тести ламають по одній умові. */
  function arrangeValid() {
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.photo.count.mockResolvedValue(1);
    prisma.interest.count.mockResolvedValue(3);
    prisma.user.findUnique.mockResolvedValue(userRow());
  }

  it('анкета вже є — 409', async () => {
    arrangeValid();
    prisma.profile.findUnique.mockResolvedValue({ userId: 'u1' });
    await expect(service.createProfile('u1', createDto)).rejects.toThrow(ConflictException);
  });

  it('немає жодного фото — 400', async () => {
    arrangeValid();
    prisma.photo.count.mockResolvedValue(0);
    await expect(service.createProfile('u1', createDto)).rejects.toThrow(
      'Додайте хоча б одне фото',
    );
  });

  it('неіснуючий інтерес — 400 з помилкою на полі interestIds', async () => {
    arrangeValid();
    prisma.interest.count.mockResolvedValue(2);

    const error = await service.createProfile('u1', createDto).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toEqual({
      message: 'Невідомий інтерес',
      errors: { interestIds: ['Невідомий інтерес'] },
    });
    expect(prisma.profile.create).not.toHaveBeenCalled();
  });

  it('успіх: ім’я — в User, координати — з UA_CITIES, інтереси — вкладеним create', async () => {
    arrangeValid();

    await service.createProfile('u1', createDto);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { name: 'Марія' },
    });
    expect(prisma.profile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        city: 'Львів',
        latitude: 49.8397,
        longitude: 24.0297,
        interests: { create: [{ interestId: 1 }, { interestId: 2 }, { interestId: 3 }] },
      }) as unknown,
    });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('одночасне створення (P2002 у БД) — теж 409', async () => {
    arrangeValid();
    prisma.profile.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    await expect(service.createProfile('u1', createDto)).rejects.toThrow(ConflictException);
  });
});

describe('ProfilesService.updateProfile', () => {
  beforeEach(() => {
    prisma.profile.findUnique.mockResolvedValue({
      city: 'Київ',
      goal: 'FRIENDSHIP',
      preferredGender: null,
      ageMin: 20,
      ageMax: 30,
      interests: [{ interestId: 1 }, { interestId: 2 }, { interestId: 3 }],
    });
    prisma.interest.count.mockResolvedValue(3);
    prisma.user.findUnique.mockResolvedValue(userRow());
  });

  it('анкети немає — 404', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);
    await expect(service.updateProfile('u1', { bio: 'x' })).rejects.toThrow(NotFoundException);
  });

  it('лише ageMin більший за збережений ageMax — 400 на полі ageMax', async () => {
    const error = await service.updateProfile('u1', { ageMin: 35 }).catch((e: unknown) => e);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      errors: { ageMax: [AGE_RANGE_MESSAGE] },
    });
    expect(prisma.profile.update).not.toHaveBeenCalled();
  });

  it('змінює лише передані поля; null у preferredGender зберігається', async () => {
    await service.updateProfile('u1', { bio: 'Новий текст', preferredGender: null });

    expect(prisma.user.update).not.toHaveBeenCalled(); // ім'я не передавали
    expect(prisma.profileInterest.deleteMany).not.toHaveBeenCalled(); // інтереси теж
    expect(prisma.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: {
        bio: 'Новий текст',
        goal: undefined,
        preferredGender: null,
        ageMin: undefined,
        ageMax: undefined,
      },
    });
  });

  it('місто → нові координати', async () => {
    await service.updateProfile('u1', { city: 'Одеса' });
    expect(prisma.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: expect.objectContaining({
        city: 'Одеса',
        latitude: 46.4825,
        longitude: 30.7233,
      }) as unknown,
    });
  });

  it('interestIds повністю замінює список', async () => {
    await service.updateProfile('u1', { interestIds: [4, 5, 6] });

    expect(prisma.profileInterest.deleteMany).toHaveBeenCalledWith({
      where: { profileId: 'u1' },
    });
    expect(prisma.profileInterest.createMany).toHaveBeenCalledWith({
      data: [
        { profileId: 'u1', interestId: 4 },
        { profileId: 'u1', interestId: 5 },
        { profileId: 'u1', interestId: 6 },
      ],
    });
  });

  describe('черга рекомендацій', () => {
    const queueCleared = () => prisma.recommendationQueueItem.deleteMany.mock.calls.length > 0;

    it.each([
      ['місто', { city: 'Одеса' as const }],
      ['ціль', { goal: 'COMMUNICATION' as const }],
      ['бажана стать', { preferredGender: 'MALE' as const }],
      ['вік', { ageMax: 40 }],
      ['інтереси', { interestIds: [1, 2, 4] }],
    ])('змінено %s — чергу очищено', async (_, dto) => {
      await service.updateProfile('u1', dto);
      expect(prisma.recommendationQueueItem.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
      });
    });

    it('змінено лише опис або імʼя — черга лишається', async () => {
      await service.updateProfile('u1', { bio: 'Інший текст', name: 'Олена' });
      expect(queueCleared()).toBe(false);
    });

    it('ті самі значення (інтереси в іншому порядку) — черга лишається', async () => {
      await service.updateProfile('u1', { city: 'Київ', ageMin: 20, interestIds: [3, 1, 2] });
      expect(queueCleared()).toBe(false);
    });
  });
});

describe('ProfilesService.deleteAccount', () => {
  it('блокує User, видаляє його (решту — каскад у БД), потім файли фото з диска', async () => {
    prisma.photo.findMany.mockResolvedValue([{ fileName: 'a.jpg' }, { fileName: 'b.png' }]);

    await service.deleteAccount('u1');

    expectLockedFirst(prisma.photo.findMany);
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(files.remove.mock.calls).toEqual([['a.jpg'], ['b.png']]);
    // файли прибираються лише після видалення з БД
    expect(files.remove.mock.invocationCallOrder[0]).toBeGreaterThan(
      prisma.user.delete.mock.invocationCallOrder[0],
    );
  });

  it("пари читаються до видалення; після — відключення сокетів і 'chat:deleted' партнерам", async () => {
    const matches = [{ id: 'm1', userAId: 'u1', userBId: 'u2' }];
    prisma.photo.findMany.mockResolvedValue([]);
    prisma.match.findMany.mockResolvedValue(matches);

    await service.deleteAccount('u1');

    expect(prisma.match.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, OR: [{ userAId: 'u1' }, { userBId: 'u1' }] },
      select: { id: true, userAId: true, userBId: true },
    });
    expect(prisma.match.findMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.user.delete.mock.invocationCallOrder[0],
    );
    expect(gateway.userRemoved).toHaveBeenCalledWith('u1', matches);
  });

  it('помилка БД — файли лишаються на диску', async () => {
    prisma.photo.findMany.mockResolvedValue([{ fileName: 'a.jpg' }]);
    prisma.user.delete.mockRejectedValue(new Error('db'));

    await expect(service.deleteAccount('u1')).rejects.toThrow('db');
    expect(files.remove).not.toHaveBeenCalled();
    expect(gateway.userRemoved).not.toHaveBeenCalled();
  });
});

describe('ProfilesService.listPhotos', () => {
  it('повертає свої фото за position з url', async () => {
    prisma.photo.findMany.mockResolvedValue([photo('a', 0), photo('b', 1)]);

    await expect(service.listPhotos('u1')).resolves.toEqual([
      { id: 'a', url: '/uploads/a.jpg', position: 0 },
      { id: 'b', url: '/uploads/b.jpg', position: 1 },
    ]);
    expect(prisma.photo.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      orderBy: { position: 'asc' },
    });
  });
});
