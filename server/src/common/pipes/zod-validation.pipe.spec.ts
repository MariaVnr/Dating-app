import { BadRequestException } from '@nestjs/common';
import { loginSchema } from '@dating/shared';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(loginSchema);

  it('повертає очищені дані, якщо вони коректні', () => {
    expect(pipe.transform({ email: '  User@Mail.com ', password: 'x' })).toEqual({
      email: 'user@mail.com',
      password: 'x',
    });
  });

  it('кидає 400 з помилками по полях', () => {
    try {
      pipe.transform({ email: 'not-an-email', password: '' });
      fail('мала бути помилка');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const body = (e as BadRequestException).getResponse() as { errors: Record<string, string[]> };
      expect(Object.keys(body.errors).sort()).toEqual(['email', 'password']);
    }
  });
});
