import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { MailService } from '../../../infra/cloud/mail/mail.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';

type NotifyType = 'payout' | 'invoice' | 'kyc' | 'system' | 'report';

export interface NotifyInput {
  type: NotifyType;
  title: string;
  body: string;
  deepLink?: string;
  channels?: ('push' | 'email')[];
}

@Injectable()
export class MoneyNotifier {
  private readonly log = new Logger(MoneyNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly mail: MailService,
  ) {}

  async creator(creatorId: string, input: NotifyInput): Promise<void> {
    try {
      const c = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { userId: true } });
      if (c) await this.notifications.notify(c.userId, { ...input, channels: input.channels ?? ['push'] });
    } catch (err) {
      this.log.warn(`creator notify failed (${creatorId}): ${(err as Error).message}`);
    }
  }

  async brandFinance(brandId: string, input: NotifyInput): Promise<void> {
    try {
      const members = await this.prisma.brandMember.findMany({
        where: { brandId, removedAt: null, role: { in: ['owner', 'finance'] } },
        select: { userId: true },
      });
      await Promise.all(members.map((m) => this.notifications.notify(m.userId, { ...input, channels: input.channels ?? ['push'] })));
    } catch (err) {
      this.log.warn(`brand notify failed (${brandId}): ${(err as Error).message}`);
    }
  }

  async brandBillingEmail(brandId: string, mail: { subject: string; heading: string; paragraphs: string[]; url?: string; ctaLabel?: string }): Promise<void> {
    try {
      const brand = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { billingEmail: true, name: true } });
      let to = brand?.billingEmail ?? null;
      if (!to) {
        const owner = await this.prisma.brandMember.findFirst({
          where: { brandId, removedAt: null, role: 'owner' },
          select: { user: { select: { email: true } } },
        });
        to = owner?.user.email ?? null;
      }
      if (!to) return;
      await this.mail.send({ to, template: 'generic', data: { brandName: brand?.name, ctaLabel: 'Open Velvet Pitch', ...mail }, subject: mail.subject });
    } catch (err) {
      this.log.warn(`brand billing email failed (${brandId}): ${(err as Error).message}`);
    }
  }
}
