import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { MailService } from '../../infra/cloud/mail/mail.service.js';
import { ConfigService } from '../../config/config.service.js';

export interface PrivacyMail {
  subject: string;
  heading: string;
  paragraphs: string[];
  url?: string;
  ctaLabel?: string;
}

@Injectable()
export class PrivacyMailerService {
  private readonly logger = new Logger(PrivacyMailerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  get webUrl(): string {
    return String(this.config.get('PUBLIC_WEB_URL')).replace(/\/$/, '');
  }

  get privacyUrl(): string {
    return `${this.webUrl}/privacy/`;
  }

  async resolveRecipient(userId: string): Promise<{ email: string; name: string } | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, kind: true, creator: { select: { contact: { select: { emailEnc: true } } } } },
    });
    if (!user) return null;
    if (user.email) return { email: user.email, name: user.name };
    const enc = user.creator?.contact?.emailEnc;
    if (!enc) return null;
    return { email: await this.crypto.decrypt(enc), name: user.name };
  }

  async sendToUser(userId: string, mail: PrivacyMail): Promise<boolean> {
    const to = await this.resolveRecipient(userId);
    if (!to) {
      this.logger.warn({ userId }, 'No email on file for privacy mail');
      return false;
    }
    return this.sendTo(to.email, mail);
  }

  async sendTo(email: string, mail: PrivacyMail): Promise<boolean> {
    try {
      await this.mail.send({
        to: email,
        template: 'generic',
        subject: mail.subject,
        data: {
          subject: mail.subject,
          heading: mail.heading,
          paragraphs: mail.paragraphs,
          url: mail.url,
          ctaLabel: mail.ctaLabel ?? 'Open Velvet Pitch',
          privacyUrl: this.privacyUrl,
        },
      });
      return true;
    } catch (err) {
      this.logger.error({ err }, 'Privacy mail delivery failed');
      return false;
    }
  }
}
