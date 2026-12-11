import type { ConfigService } from '@nestjs/config';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Env } from '../config/env';
import { FileStorageService } from './file-storage.service';
import { detectImageType } from './image-type';

// Початки справжніх файлів: сигнатура + кілька довільних байтів далі
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const GIF = Buffer.from('GIF89a......', 'ascii');
const TEXT = Buffer.from('це не картинка', 'utf8');

describe('detectImageType', () => {
  it('справжній PNG', () => expect(detectImageType(PNG)).toBe('image/png'));
  it('справжній JPEG', () => expect(detectImageType(JPEG)).toBe('image/jpeg'));
  it('текст — null', () => expect(detectImageType(TEXT)).toBeNull());
  it('GIF — null (дозволені лише PNG і JPEG)', () => expect(detectImageType(GIF)).toBeNull());
  it('порожній буфер — null', () => expect(detectImageType(Buffer.alloc(0))).toBeNull());
  it('обрізана сигнатура PNG — null', () => expect(detectImageType(PNG.subarray(0, 4))).toBeNull());
});

describe('FileStorageService.save — перевірка формату', () => {
  let dir: string;
  let storage: FileStorageService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'uploads-')); // тимчасова папка замість UPLOAD_DIR
    const config = {
      get: (key: keyof Env) => ({ UPLOAD_DIR: dir, MAX_PHOTO_MB: 5 })[key as string],
    };
    storage = new FileStorageService(config as unknown as ConfigService<Env, true>);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const file = (buffer: Buffer, mimetype: string) => ({ buffer, mimetype, size: buffer.length });

  it('PNG із заявленим типом image/jpeg — 400, на диск нічого не пишеться', async () => {
    await expect(storage.save(file(PNG, 'image/jpeg'))).rejects.toThrow(
      'Дозволені лише фото у форматі JPEG або PNG',
    );
    expect(await readdir(dir)).toEqual([]);
  });

  it('текст із заявленим типом image/png — 400', async () => {
    await expect(storage.save(file(TEXT, 'image/png'))).rejects.toThrow(
      'Дозволені лише фото у форматі JPEG або PNG',
    );
  });

  it('справжній JPEG зберігається з розширенням .jpg', async () => {
    const name = await storage.save(file(JPEG, 'image/jpeg'));
    expect(name).toMatch(/\.jpg$/);
    expect(await readdir(dir)).toEqual([name]);
  });
});
