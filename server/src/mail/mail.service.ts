import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';
import { Env } from '../config/env';

/** Надсилання листів через SMTP (локально — Mailpit, листи видно на http://localhost:8025). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    this.transporter = nodemailer.createTransport({
      host: config.get('SMTP_HOST'),
      port: config.get('SMTP_PORT'),
      secure: false,
    });
    this.from = config.get('SMTP_FROM');
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to, subject, text });
    this.logger.log(`Лист «${subject}» надіслано на ${to}`);
  }

  /** UC-01: код підтвердження email. */
  sendOtp(to: string, code: string, ttlMinutes: number) {
    return this.send(
      to,
      'Код підтвердження реєстрації',
      `Ваш код підтвердження: ${code}\nКод дійсний ${ttlMinutes} хв. Якщо ви не реєструвалися, проігноруйте цей лист.`,
    );
  }

  /** UC-12: повідомлення про блокування профілю. */
  sendBlocked(to: string, reason: string) {
    return this.send(
      to,
      'Ваш профіль заблоковано',
      `Профіль заблоковано адміністратором. Причина: ${reason}`,
    );
  }
}
