import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';

/**
 * ParseUUIDPipe з українським текстом 400 замість стандартного «Validation failed (uuid is expected)».
 * Використання: @Param('id', uuidPipe('Некоректний ідентифікатор')) id: string
 * optional = true — для необов'язкового параметра (?before=): відсутній пропускається як undefined.
 */
export const uuidPipe = (message: string, optional = false) =>
  new ParseUUIDPipe({ optional, exceptionFactory: () => new BadRequestException(message) });
