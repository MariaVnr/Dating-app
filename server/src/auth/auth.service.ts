import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import { randomBytes, randomInt } from 'node:crypto';
import * as argon2 from 'argon2';
import {
  ERROR_CODES,
  type LoginDto,
  type RegisterDto,
  type ResendOtpDto,
  type VerifyOtpDto,
} from '@dating/shared';
import type { JwtPayload } from '../common/decorators/current-user.decorator';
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
    private readonly jwt: JwtService,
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
    // Повторна реєстрація теж надсилає код, тому й тут діє пауза — до будь-яких змін у БД
    if (existing) await this.assertResendAllowed(existing.id);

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

  /**
   * UC-01, FR-3: надсилає новий OTP-код, якщо акаунт ще не підтверджено.
   * sendOtp видаляє старий код, тож новий код має повний строк дії й нові 5 спроб.
   */
  async resendOtp(dto: ResendOtpDto): Promise<{ email: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // Якщо акаунта немає або він уже ACTIVE/BLOCKED — тихо нічого не робимо і відповідаємо так само,
    // щоб за відповіддю не можна було з'ясувати, чи зареєстрований email
    if (user?.status === 'PENDING') {
      await this.assertResendAllowed(user.id);
      await this.sendOtp(user.id, user.email);
    }
    return { email: dto.email };
  }

  /**
   * UC-01, FR-3: перевіряє OTP-код, активує обліковий запис (PENDING -> ACTIVE) і видає JWT.
   * Код діє OTP_TTL_MINUTES хвилин і допускає не більше OTP_MAX_ATTEMPTS спроб.
   */
  async verifyOtp(dto: VerifyOtpDto): Promise<{ accessToken: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // Однакова відповідь для «немає такого email» і «вже підтверджено» — не підказуємо, які email існують
    if (!user || user.status !== 'PENDING') {
      throw new BadRequestException('Невірний email або код');
    }

    // Після sendOtp у користувача лише один код, але беремо найновіший невикористаний — про всяк випадок
    const otp = await this.prisma.otpCode.findFirst({
      where: { userId: user.id, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) {
      throw new BadRequestException('Код не знайдено. Запросіть новий код');
    }
    if (otp.expiresAt < new Date()) {
      throw new BadRequestException('Строк дії коду минув. Запросіть новий код');
    }

    // Спершу зараховуємо спробу, і лише потім перевіряємо код. Умова attempts < max виконується
    // в самій БД разом з оновленням, тож навіть паралельні запити не дадуть перевищити ліміт.
    const maxAttempts = this.config.get('OTP_MAX_ATTEMPTS', { infer: true });
    const { count } = await this.prisma.otpCode.updateMany({
      where: { id: otp.id, attempts: { lt: maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0) {
      throw new BadRequestException('Вичерпано кількість спроб. Запросіть новий код');
    }

    // У БД лежить лише хеш коду, тому порівнюємо через argon2.verify, а не через ===
    const isValid = await argon2.verify(otp.codeHash, dto.code);
    if (!isValid) {
      const left = maxAttempts - (otp.attempts + 1);
      throw new BadRequestException(`Невірний код. Залишилось спроб: ${Math.max(left, 0)}`);
    }

    // Обидві зміни в одній транзакції: або код використано й акаунт активний, або нічого не змінилось
    const [, activeUser] = await this.prisma.$transaction([
      this.prisma.otpCode.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } }),
    ]);

    return { accessToken: await this.signToken(activeUser) };
  }

  /** UC-02, FR-4: вхід за email і паролем → JWT. */
  async login(dto: LoginDto): Promise<{ accessToken: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    // argon2.verify виконуємо завжди, навіть якщо користувача немає: інакше відповідь для
    // неіснуючого email приходила б помітно швидше і видавала б, які email зареєстровані
    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const passwordOk = await argon2.verify(hash, dto.password);
    if (!user || !passwordOk) {
      // Одне повідомлення для обох випадків — не підказуємо, що саме хибне
      throw new UnauthorizedException({
        message: 'Невірний email або пароль',
        code: ERROR_CODES.INVALID_CREDENTIALS,
      });
    }

    // Статус перевіряємо лише після правильного пароля: ці повідомлення бачить тільки власник акаунта
    if (user.status === 'PENDING') {
      throw new ForbiddenException({
        message: 'Email не підтверджено. Введіть код з листа',
        code: ERROR_CODES.EMAIL_NOT_VERIFIED,
      });
    }
    if (user.status === 'BLOCKED') {
      throw new ForbiddenException({
        message: 'Акаунт заблоковано адміністратором',
        code: ERROR_CODES.ACCOUNT_BLOCKED,
      });
    }

    // lastActiveAt потрібен рекомендаційній системі (компонент активності R)
    await this.prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
    return { accessToken: await this.signToken(user) };
  }

  /**
   * GET /auth/me: дані поточного користувача. hasProfile каже клієнту, чи треба створити анкету (UC-15).
   * Існування і статус акаунта вже перевірив JwtAuthGuard.
   */
  async me(userId: string) {
    const { profile, ...user } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      // select — лише потрібні поля; passwordHash ніколи не потрапляє у відповідь
      select: {
        id: true,
        email: true,
        name: true,
        birthDate: true,
        gender: true,
        role: true,
        status: true,
        profile: { select: { userId: true } },
      },
    });
    return { ...user, hasProfile: profile !== null };
  }

  /** UC-13, FR-5: вихід. Збільшує tokenVersion — усі видані раніше токени стають недійсними. */
  async logout(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  /** Хеш випадкового пароля для «холостої» перевірки в login; створюється один раз на запуск. */
  private dummyHash?: Promise<string>;
  private getDummyHash(): Promise<string> {
    // Зберігаємо саме Promise: паралельні запити чекатимуть той самий хеш, а не рахуватимуть свій
    this.dummyHash ??= argon2.hash(randomBytes(32).toString('hex'));
    return this.dummyHash;
  }

  /** Створює JWT із вмістом JwtPayload (id, роль, версія); секрет і строк дії задано в AuthModule. */
  private signToken(user: Pick<User, 'id' | 'role' | 'tokenVersion'>): Promise<string> {
    const payload: JwtPayload = { sub: user.id, role: user.role, ver: user.tokenVersion };
    return this.jwt.signAsync(payload);
  }

  /**
   * Захист від засипання пошти листами: новий код можна отримати не частіше,
   * ніж раз на OTP_RESEND_COOLDOWN_SECONDS. Відлік ведеться від створення поточного коду.
   */
  private async assertResendAllowed(userId: string): Promise<void> {
    const lastOtp = await this.prisma.otpCode.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    if (!lastOtp) return;

    const cooldownMs = this.config.get('OTP_RESEND_COOLDOWN_SECONDS', { infer: true }) * 1000;
    const waitMs = lastOtp.createdAt.getTime() + cooldownMs - Date.now();
    if (waitMs > 0) {
      throw new HttpException(
        `Новий код можна запросити через ${Math.ceil(waitMs / 1000)} с`,
        HttpStatus.TOO_MANY_REQUESTS, // 429 — стандартний код «забагато запитів»
      );
    }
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
