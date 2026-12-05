import { Injectable } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { ConfigService } from '../../../config/config.service.js';
import { MailService, type RawMail } from './mail.service.js';

@Injectable()
export class SmtpMailService extends MailService {
  protected readonly from: string;
  private readonly transport: Transporter;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('EMAIL_FROM');
    const host = config.get('SMTP_HOST');
    if (!host) throw new Error('SMTP_HOST is required for EMAIL_PROVIDER=smtp');
    const user = config.get('SMTP_USER');
    this.transport = nodemailer.createTransport({
      host,
      port: config.get('SMTP_PORT'),
      secure: config.get('SMTP_SECURE'),
      ...(user ? { auth: { user, pass: config.get('SMTP_PASS') ?? '' } } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  protected async deliver(mail: RawMail): Promise<{ messageId?: string }> {
    const info = await this.transport.sendMail({
      from: mail.from,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
    });
    return { messageId: info.messageId };
  }
}
