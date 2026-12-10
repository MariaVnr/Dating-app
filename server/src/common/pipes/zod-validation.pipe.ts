import { BadRequestException, PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/**
 * Перевіряє дані запиту Zod-схемою зі спільного пакета @dating/shared.
 * Використання: @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto
 * У разі помилки — 400 з переліком помилок по полях, які клієнт показує біля полів форми.
 */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Помилка валідації',
        errors: z.flattenError(result.error).fieldErrors,
      });
    }
    return result.data;
  }
}
