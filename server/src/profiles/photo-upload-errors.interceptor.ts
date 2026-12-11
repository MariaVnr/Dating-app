import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { catchError, Observable, throwError } from 'rxjs';
import { FileStorageService } from '../files/file-storage.service';

/**
 * Multer, дійшовши до limits.fileSize, обриває завантаження, а Nest перетворює це на
 * 413 «File too large» англійською. Клієнт чекає 400 з українським текстом, як і для
 * інших помилок форми, тому тут підміняємо помилку.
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
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException ? this.files.tooLargeError() : error,
          ),
        ),
      );
  }
}
