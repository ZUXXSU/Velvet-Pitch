import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { MailTemplateName } from '../../../infra/cloud/mail/templates.js';
import { MailService } from '../../../infra/cloud/mail/mail.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { PushService } from '../../../infra/push/push.service.js';
import { JobRegistry } from '../../../infra/queue/job-registry.js';
import { EMAIL_JOBS, NOTIFY_JOBS } from './notification.service.js';

interface NotificationJob {
  notificationId: string;
}

export interface SendEmailJob {
  to: string;
  template: MailTemplateName;
  data: Record<string, unknown>;
  subject?: string;
}

@Injectable()
export class NotificationProcessors implements OnModuleInit {
  private readonly logger = new Logger(NotificationProcessors.name);

  constructor(
    private readonly registry: JobRegistry,
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    this.registry.register<NotificationJob>('notify', NOTIFY_JOBS.push, (data) => this.deliverPush(data));
    this.registry.register<NotificationJob>('email', EMAIL_JOBS.notification, (data) => this.deliverEmail(data));
    this.registry.register<SendEmailJob>('email', EMAIL_JOBS.send, (data) =>
      this.mail.send({ to: data.to, template: data.template, data: { ...this.defaults(), ...data.data }, subject: data.subject }),
    );
  }

  private defaults(): Record<string, unknown> {
    return { appUrl: this.config.get('PUBLIC_WEB_URL'), privacyUrl: `${this.config.get('PUBLIC_WEB_URL').replace(/\/$/, '')}/privacy/` };
  }

  private async deliverPush({ notificationId }: NotificationJob) {
    const n = await this.prisma.notification.findUnique({ where: { id: notificationId } });
    if (!n) return { skipped: 'missing' };
    const data: Record<string, string> = { notificationId: n.id, type: n.type };
    const extra = (n.data ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(extra)) if (typeof v === 'string') data[k] = v;
    return this.push.sendToUser(n.userId, { title: n.title, body: n.body, deepLink: n.deepLink ?? undefined, data });
  }

  private async deliverEmail({ notificationId }: NotificationJob) {
    const n = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      include: { user: { select: { email: true, name: true, kind: true, creator: { select: { id: true } } } } },
    });
    if (!n) return { skipped: 'missing' };
    let to = n.user.email;
    if (!to && n.user.creator) {
      const contact = await this.prisma.creatorContact.findPlain(n.user.creator.id);
      to = contact?.email ?? null;
    }
    if (!to) {
      this.logger.warn(`No email address for notification ${notificationId}`);
      return { skipped: 'no_email' };
    }
    const base = this.config.get('PUBLIC_WEB_URL').replace(/\/$/, '');
    const ctaUrl = n.deepLink ? (n.deepLink.startsWith('http') ? n.deepLink : `${base}${n.deepLink.startsWith('/') ? '' : '/'}${n.deepLink}`) : base;
    return this.mail.send({
      to,
      template: 'notification',
      data: { ...this.defaults(), name: n.user.name, title: n.title, body: n.body, ctaUrl, ctaLabel: 'Open Velvet Pitch' },
      subject: n.title,
    });
  }
}
