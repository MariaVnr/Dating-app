import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { catchError, Observable, throwError } from 'rxjs';
import { FileStorageService } from '../files/file-storage.service';

/** Назва поля multipart-форми з файлом — та сама, що у FileInterceptor('photo'). */
export const PHOTO_FIELD = 'photo';

/**
 * Помилки multer Nest повертає англійською. Клієнт чекає 400 з українським текстом,
 * як і для інших помилок форми, тому тут підміняємо їх:
 * - завеликий файл: 413 «File too large» → 400 «Розмір фото не може перевищувати … МБ»;
 * - файл не в полі photo: 400 «Unexpected file field - file» → 400 «Надішліть фото в полі photo».
 *
 * Має стояти в @UseInterceptors ПЕРЕД FileInterceptor: тоді помилка FileInterceptor
 * приходить сюди через next.handle(), і catchError її перехоплює.
 */
@Injectable()
export class PhotoUploadErrorsInterceptor implements NestInterceptor {
  constructor(private readonly files: FileStorageService) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next
      .handle()
      .pipe(catchError((error: unknown) => throwError(() => this.translate(error))));
  }

  private translate(error: unknown): unknown {
    if (error instanceof PayloadTooLargeException) return this.files.tooLargeError();

    // Nest кладе оригінальну помилку multer у cause. Дивимось на її code, а не на текст:
    // текст multer міняється між версіями («Unexpected field» → «Unexpected file field»)
    const cause = error instanceof BadRequestException ? error.cause : undefined;
    const multer = cause as { code?: string; field?: string } | undefined;
    if (multer?.code === 'LIMIT_UNEXPECTED_FILE') {
      // Той самий код multer дає і на другий файл у правильному полі (FileInterceptor приймає один)
      return new BadRequestException(
        multer.field === PHOTO_FIELD
          ? 'Надсилайте по одному фото за запит'
          : `Надішліть фото в полі ${PHOTO_FIELD}`,
      );
    }
    return error;
  }
}
