import { Injectable, Logger } from '@nestjs/common';
import type { Notification as NotificationDto, NotificationType, NotificationsQuery, Paginated } from '@velvet/shared';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';

export type NotifyChannel = 'push' | 'email';

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  deepLink?: string | null;
  data?: Record<string, string>;
  channels?: NotifyChannel[];
}

export const NOTIFY_JOBS = { push: 'push' } as const;
export const EMAIL_JOBS = { notification: 'notification', send: 'send' } as const;

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  async notify(userId: string, input: NotifyInput): Promise<{ id: string }> {
    const row = await this.prisma.notification.create({
      data: {
        userId,
        type: input.type,
        title: input.title.slice(0, 200),
        body: input.body.slice(0, 2000),
        deepLink: input.deepLink ?? null,
        data: input.data ? (input.data as Prisma.InputJsonValue) : undefined,
      },
      select: { id: true },
    });
    const channels = new Set<NotifyChannel>(input.channels ?? ['push']);
    try {
      if (channels.has('push')) {
        await this.queue.enqueue('notify', NOTIFY_JOBS.push, { notificationId: row.id }, { jobId: `push-${row.id}` });
      }
      if (channels.has('email')) {
        await this.queue.enqueue('email', EMAIL_JOBS.notification, { notificationId: row.id }, { jobId: `mail-${row.id}` });
      }
    } catch (err) {
      this.logger.error(`Failed to enqueue delivery for notification ${row.id}: ${(err as Error).message}`);
    }
    return row;
  }

  async notifyMany(userIds: string[], input: NotifyInput): Promise<number> {
    const unique = [...new Set(userIds)];
    for (const id of unique) await this.notify(id, input);
    return unique.length;
  }

  async list(userId: string, query: Partial<NotificationsQuery> = {}): Promise<Paginated<NotificationDto> & { unread: number }> {
    const p = parsePage(query);
    const where: Prisma.NotificationWhereInput = { userId, ...(query.unread ? { readAt: null } : {}) };
    const [rows, total, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: p.skip, take: p.take }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { ...toPage(rows.map(toDto), total, p.page, p.pageSize), unread };
  }

  async markRead(userId: string, id: string): Promise<NotificationDto> {
    const existing = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!existing) throw AppError.notFound('Notification');
    const row = existing.readAt ? existing : await this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
    return toDto(row);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const res = await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: res.count };
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }
}

function toDto(row: { id: string; type: NotificationType; title: string; body: string; deepLink: string | null; readAt: Date | null; createdAt: Date }): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    deepLink: row.deepLink,
    read: row.readAt !== null,
    at: row.createdAt.toISOString(),
  };
}
