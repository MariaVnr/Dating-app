import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { firstValueFrom, throwError } from 'rxjs';
import type { FileStorageService } from '../files/file-storage.service';
import { PhotoUploadErrorsInterceptor } from './photo-upload-errors.interceptor';

describe('PhotoUploadErrorsInterceptor', () => {
  const files = {
    tooLargeError: () => new BadRequestException('Розмір фото не може перевищувати 5 МБ'),
  };
  const interceptor = new PhotoUploadErrorsInterceptor(files as unknown as FileStorageService);
  const context = {} as ExecutionContext;
  /** next.handle(), що завершується помилкою — як FileInterceptor при завеликому файлі. */
  const failingWith = (error: Error): CallHandler => ({ handle: () => throwError(() => error) });

  it('413 від multer → 400 з українським текстом', async () => {
    const result = interceptor.intercept(context, failingWith(new PayloadTooLargeException()));
    await expect(firstValueFrom(result)).rejects.toThrow(
      new BadRequestException('Розмір фото не може перевищувати 5 МБ'),
    );
  });

  /** Так Nest загортає помилку multer: BadRequestException з оригіналом у cause. */
  const unexpectedField = (field: string) =>
    new BadRequestException(`Unexpected file field - ${field}`, {
      cause: Object.assign(new Error('Unexpected file field'), {
        code: 'LIMIT_UNEXPECTED_FILE',
        field,
      }),
    });

  it('файл не в полі photo → 400 «Надішліть фото в полі photo»', async () => {
    const result = interceptor.intercept(context, failingWith(unexpectedField('file')));
    await expect(firstValueFrom(result)).rejects.toThrow(
      new BadRequestException('Надішліть фото в полі photo'),
    );
  });

  it('другий файл у полі photo → 400 «Надсилайте по одному фото за запит»', async () => {
    const result = interceptor.intercept(context, failingWith(unexpectedField('photo')));
    await expect(firstValueFrom(result)).rejects.toThrow(
      new BadRequestException('Надсилайте по одному фото за запит'),
    );
  });

  it('інші помилки пропускає без змін', async () => {
    const error = new NotFoundException();
    const result = interceptor.intercept(context, failingWith(error));
    await expect(firstValueFrom(result)).rejects.toBe(error);
  });
});
