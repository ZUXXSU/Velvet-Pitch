import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type { ModerationQuery, ModerationResolve } from '../admin.schemas.js';
import { STRIKE_SUSPEND_THRESHOLD } from '../admin.constants.js';
import { pageMeta, toIso } from '../admin.mappers.js';

type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
type ModerationStatus = 'pending' | 'allowed' | 'masked' | 'struck';

const STATUS_FOR_ACTION: Record<ModerationResolve['action'], ModerationStatus> = {
  allow: 'allowed',
  mask: 'masked',
  strike: 'struck',
};

@Injectable()
export class AdminModerationService {
  private readonly logger = new Logger(AdminModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  async list(q: ModerationQuery) {
    const where = {
      status: q.status,
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.moderationItem.findMany({
        where,
        orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.moderationItem.count({ where }),
    ]);
    const userIds = [...new Set(rows.map((r) => r.userId).filter((u): u is string => !!u))];
    const [users, strikeRows] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, kind: true, status: true } }),
      this.activeStrikesFor(userIds),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    return {
      data: rows.map((r) => {
        const u = r.userId ? userMap.get(r.userId) : undefined;
        return {
          id: r.id,
          entityType: r.entityType,
          entityId: r.entityId,
          field: r.field,
          masked: r.masked,
          detectors: r.detectors,
          score: r.score,
          status: r.status,
          action: r.action ?? undefined,
          reviewerId: r.reviewerId ?? undefined,
          decidedAt: toIso(r.decidedAt),
          createdAt: r.createdAt.toISOString(),
          user: u ? { id: u.id, name: u.name, kind: u.kind, status: u.status, activeStrikes: strikeRows.get(u.id) ?? 0 } : undefined,
        };
      }),
      meta: pageMeta(q.page, q.pageSize, total),
    };
  }

  async resolve(id: string, body: ModerationResolve, actor: AuthUser, ip?: string) {
    const item = await this.prisma.moderationItem.findUnique({ where: { id } });
    if (!item) throw new AppError('NOT_FOUND', 'Moderation item not found', 404);
    if (item.status !== 'pending') throw new AppError('ALREADY_RESOLVED', `Item already resolved as ${item.status}`, 409);

    const status = STATUS_FOR_ACTION[body.action];
    const text = body.action === 'allow' ? await this.crypto.decrypt(item.originalEnc) : item.masked;

    const { suspended, strikes } = await this.prisma.$transaction(async (tx) => {
      const res = await tx.moderationItem.updateMany({
        where: { id, status: 'pending' },
        data: { status, action: body.action, reviewerId: actor.userId, decidedAt: new Date() },
      });
      if (res.count !== 1) throw new AppError('ALREADY_RESOLVED', 'Item was resolved concurrently', 409);
      await this.applyText(tx, item.entityType, item.entityId, item.field, text, body.action !== 'allow');

      if (body.action !== 'strike' || !item.userId) return { suspended: false, strikes: 0 };
      await tx.userViolation.create({
        data: { userId: item.userId, moderationItemId: id, kind: 'contact_leak', strike: 1, note: body.note ?? null, createdById: actor.userId },
      });
      await tx.creator.updateMany({ where: { userId: item.userId }, data: { strikes: { increment: 1 } } });
      const agg = await tx.userViolation.aggregate({
        where: { userId: item.userId, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        _sum: { strike: true },
      });
      const strikes = agg._sum.strike ?? 0;
      if (strikes < STRIKE_SUSPEND_THRESHOLD) return { suspended: false, strikes };
      await tx.user.update({ where: { id: item.userId }, data: { status: 'suspended' } });
      await tx.creator.updateMany({ where: { userId: item.userId }, data: { status: 'suspended' } });
      await tx.authSession.updateMany({
        where: { userId: item.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'suspended_strikes' },
      });
      return { suspended: true, strikes };
    });

    await this.audit.record({
      actorId: actor.userId,
      action: `moderation.${body.action}`,
      entityType: 'moderation_item',
      entityId: id,
      before: { status: 'pending' },
      after: { status, target: `${item.entityType}:${item.entityId}`, field: item.field, strikes, suspended, note: body.note },
      ip,
    });

    if (item.userId && body.action === 'strike') {
      await this.notifications.notify(item.userId, suspended
        ? {
            type: 'system',
            title: 'Account suspended',
            body: `Your account has been suspended after ${strikes} policy strikes for sharing contact details. Contact support to appeal.`,
            channels: ['push', 'email'],
          }
        : {
            type: 'system',
            title: 'Policy warning',
            body: `Sharing contact details is not allowed on Velvet Pitch. This is strike ${strikes} of ${STRIKE_SUSPEND_THRESHOLD}.`,
            channels: ['push', 'email'],
          });
      if (suspended) {
        await this.audit.record({
          actorId: actor.userId,
          action: 'user.suspend',
          entityType: 'user',
          entityId: item.userId,
          after: { reason: 'strikes', strikes },
          ip,
        });
      }
    }
    return { id, status, strikes: item.userId ? strikes : undefined, suspended };
  }

  private async applyText(tx: Tx, entityType: string, entityId: string, field: string, text: string, masked: boolean) {
    switch (entityType) {
      case 'application':
        await tx.application.updateMany({ where: { id: entityId }, data: { note: text, noteMasked: masked } });
        return;
      case 'campaign':
        await tx.campaign.updateMany({ where: { id: entityId }, data: { guidelines: text, guidelinesMasked: masked } });
        return;
      case 'campaign_request':
        await tx.campaignRequest.updateMany({ where: { id: entityId }, data: { brief: text, briefMasked: masked } });
        return;
      case 'submission':
        await tx.applicationSubmission.updateMany({ where: { id: entityId }, data: { caption: text, captionMasked: masked } });
        return;
      case 'creator_bio':
        await tx.creator.updateMany({ where: { id: entityId }, data: { bio: text } });
        return;
      case 'brand_profile':
        if (field === 'about') await tx.brand.updateMany({ where: { id: entityId }, data: { about: text } });
        return;
      case 'portfolio':
        if (field === 'title') await tx.portfolioItem.updateMany({ where: { id: entityId }, data: { title: text } });
        if (field === 'brandName') await tx.portfolioItem.updateMany({ where: { id: entityId }, data: { brandName: text } });
        return;
      default:
        this.logger.warn({ entityType, entityId, field }, 'Unknown moderation entity type; text not re-applied');
    }
  }

  private async activeStrikesFor(userIds: string[]) {
    if (!userIds.length) return new Map<string, number>();
    const rows = await this.prisma.userViolation.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      _sum: { strike: true },
    });
    return new Map(rows.map((r) => [r.userId, r._sum.strike ?? 0]));
  }
}
