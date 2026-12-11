import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';

/**
 * ParseUUIDPipe з українським текстом 400 замість стандартного «Validation failed (uuid is expected)».
 * Використання: @Param('id', uuidPipe('Некоректний ідентифікатор')) id: string
 */
export const uuidPipe = (message: string) =>
  new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException(message) });
