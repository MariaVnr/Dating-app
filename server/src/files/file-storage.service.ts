import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Env } from '../config/env';
import { detectImageType, IMAGE_EXTENSIONS } from './image-type';

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/** Зберігання фотографій профілів у локальній папці UPLOAD_DIR */
@Injectable()
export class FileStorageService implements OnModuleInit {
  private readonly dir: string;
  private readonly maxBytes: number;

  constructor(config: ConfigService<Env, true>) {
    this.dir = resolve(config.get('UPLOAD_DIR'));
    this.maxBytes = config.get('MAX_PHOTO_MB') * 1024 * 1024;
  }

  async onModuleInit() {
    await mkdir(this.dir, { recursive: true });
  }

  /** Перевіряє формат (JPEG/PNG за вмістом) і розмір, зберігає файл, повертає згенероване ім'я. */
  async save(file: UploadedImage): Promise<string> {
    // Формат — за першими байтами файлу. Заявлений клієнтом mimetype має з ним збігатися:
    // текст з типом image/png або PNG, надісланий як image/jpeg, відхиляємо
    const type = detectImageType(file.buffer);
    if (!type || type !== file.mimetype) {
      throw new BadRequestException('Дозволені лише фото у форматі JPEG або PNG');
    }
    if (file.size > this.maxBytes) throw this.tooLargeError();
    const fileName = `${randomUUID()}${IMAGE_EXTENSIONS[type]}`;
    await writeFile(join(this.dir, fileName), file.buffer);
    return fileName;
  }

  tooLargeError(): BadRequestException {
    return new BadRequestException(
      `Розмір фото не може перевищувати ${this.maxBytes / 1024 / 1024} МБ`,
    );
  }

  async remove(fileName: string): Promise<void> {
    await unlink(join(this.dir, fileName)).catch(() => undefined);
  }

  /** Адреса, за якою клієнт завантажує фото. */
  url(fileName: string): string {
    return `/uploads/${fileName}`;
  }
}
