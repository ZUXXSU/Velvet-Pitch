import { Injectable, Logger } from '@nestjs/common';
import type { BrandRole } from '@velvet/shared';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { NotificationService, type NotifyInput } from '../core/notifications/notification.service.js';
import { BRAND_DECIDER_ROLES, STAFF_NOTIFY_LIMIT } from './marketplace.constants.js';

@Injectable()
export class MarketplaceNotifier {
  private readonly logger = new Logger(MarketplaceNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async toUser(userId: string, input: NotifyInput): Promise<void> {
    try {
      await this.notifications.notify(userId, input);
    } catch (error) {
      this.logger.warn(`notify user ${userId} failed: ${String(error)}`);
    }
  }

  async toCreator(creatorId: string, input: NotifyInput): Promise<void> {
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { userId: true } });
    if (creator) await this.toUser(creator.userId, input);
  }

  async toBrand(brandId: string, input: NotifyInput, roles: readonly BrandRole[] = BRAND_DECIDER_ROLES): Promise<void> {
    const members = await this.prisma.brandMember.findMany({
      where: { brandId, removedAt: null, role: { in: [...roles] }, user: { status: 'active' } },
      select: { userId: true },
    });
    await this.many(members.map((m) => m.userId), input);
  }

  async toStaffWithPermission(permission: string, input: NotifyInput): Promise<void> {
    const staff = await this.prisma.user.findMany({
      where: {
        kind: 'admin',
        status: 'active',
        deletedAt: null,
        userRoles: { some: { role: { scope: 'admin', deletedAt: null, permissions: { some: { permissionKey: permission, inverted: false } } } } },
      },
      select: { id: true },
      take: STAFF_NOTIFY_LIMIT,
    });
    await this.many(staff.map((s) => s.id), input);
  }

  private async many(userIds: string[], input: NotifyInput): Promise<void> {
    if (!userIds.length) return;
    try {
      await this.notifications.notifyMany(userIds, input);
    } catch (error) {
      this.logger.warn(`notifyMany failed: ${String(error)}`);
    }
  }
}
