import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';
import { Env } from '../config/env';

const KYIV_DATE_TIME = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
export const formatKyivDateTime = (date: Date) => KYIV_DATE_TIME.format(date);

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

  /**
   * UC-12: повідомлення про блокування профілю.
   * until — до коли діє блокування; null — безстроково.
   */
  sendBlocked(to: string, block: { reason: string; until: Date | null; comment: string | null }) {
    const term = block.until ? `до ${formatKyivDateTime(block.until)}` : 'безстроково';
    const lines = [
      'Ваш профіль заблоковано адміністратором SparkMatch.',
      `Причина: ${block.reason}`,
      `Строк: ${term}`,
    ];
    if (block.comment) lines.push(`Коментар модератора: ${block.comment}`);
    return this.send(to, 'Ваш профіль заблоковано', lines.join('\n'));
  }
}
