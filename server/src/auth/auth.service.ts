import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomInt } from 'node:crypto';
import * as argon2 from 'argon2';
import type { RegisterDto } from '@dating/shared';
import { Env } from '../config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

/** реєстрація з OTP, вхід, вихід (UC-01, UC-02, UC-13; FR-2…FR-5). */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * UC-01, FR-3: створює обліковий запис зі статусом PENDING і надсилає OTP-код на email.
   * Якщо email уже є, але не підтверджений (користувач не ввів код), — оновлює дані й надсилає новий код.
   */
  async register(dto: RegisterDto): Promise<{ email: string }> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing && existing.status !== 'PENDING') {
      throw new ConflictException('Користувач з таким email уже зареєстрований');
    }

    // Пароль ніколи не зберігається відкритим текстом — лише хеш Argon2
    const data = {
      email: dto.email,
      passwordHash: await argon2.hash(dto.password),
      name: dto.name,
      birthDate: dto.birthDate,
      gender: dto.gender,
    };
    const user = existing
      ? await this.prisma.user.update({ where: { id: existing.id }, data })
      : await this.prisma.user.create({ data });

    await this.sendOtp(user.id, user.email);
    return { email: user.email };
  }

  /** Генерує шестизначний код, зберігає його хеш (старі коди видаляє) і надсилає лист. */
  private async sendOtp(userId: string, email: string): Promise<void> {
    // randomInt з node:crypto — криптографічно стійкий генератор, на відміну від Math.random
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const ttlMinutes = this.config.get('OTP_TTL_MINUTES', { infer: true });

    await this.prisma.$transaction([
      this.prisma.otpCode.deleteMany({ where: { userId } }),
      this.prisma.otpCode.create({
        data: {
          userId,
          codeHash: await argon2.hash(code),
          expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
        },
      }),
    ]);

    await this.mail.sendOtp(email, code, ttlMinutes);
  }
}
