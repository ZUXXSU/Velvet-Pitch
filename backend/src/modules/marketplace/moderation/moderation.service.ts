import { Injectable, Logger } from '@nestjs/common';
import { scanContact, type ContactScanOptions, type ContactScanResult, type ModerationAction } from '@velvet/shared';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import {
  MODERATION_ENTITY,
  STRIKE_RESTRICT_THRESHOLD,
  STRIKE_SUSPEND_THRESHOLD,
  STRIKE_TTL_DAYS,
  type ModerationEntityType,
} from '../marketplace.constants.js';
import { toIso } from '../marketplace.util.js';

export interface ModerationInspection {
  original: string;
  text: string;
  flagged: boolean;
  action: 'allow' | 'mask' | 'review';
  score: number;
  result: ContactScanResult;
}

export interface ModerationScanOutcome {
  text: string;
  masked: boolean;
  action: 'allow' | 'mask' | 'review';
  itemId: string | null;
}

export interface ModerationContext {
  userId?: string | null;
  options?: ContactScanOptions;
  tx?: PrismaTx;
}

export interface ModerationListFilter {
  status?: 'pending' | 'allowed' | 'masked' | 'struck';
  entityType?: string;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  inspect(text: string | null | undefined, options?: ContactScanOptions): ModerationInspection {
    const original = text ?? '';
    const result = scanContact(original, options);
    if (!result.hasContact) {
      return { original, text: original, flagged: false, action: 'allow', score: result.score, result };
    }
    return { original, text: result.masked, flagged: true, action: result.action, score: result.score, result };
  }

  async scan(
    entityType: ModerationEntityType | string,
    entityId: string,
    field: string,
    text: string | null | undefined,
    ctx: ModerationContext = {},
  ): Promise<ModerationScanOutcome> {
    const inspection = this.inspect(text, ctx.options);
    if (!inspection.flagged) return { text: inspection.text, masked: false, action: 'allow', itemId: null };
    const itemId = await this.record(inspection, entityType, entityId, field, ctx.userId ?? null, ctx.tx);
    return { text: inspection.text, masked: true, action: inspection.action, itemId };
  }

  async record(
    inspection: ModerationInspection,
    entityType: string,
    entityId: string,
    field: string,
    userId: string | null,
    tx?: PrismaTx,
  ): Promise<string | null> {
    if (!inspection.flagged) return null;
    const originalEnc = await this.crypto.encrypt(inspection.original);
    const detectors = inspection.result.findings.map((f) => ({
      type: f.type,
      score: f.score,
      start: f.start,
      end: f.end,
      obfuscated: f.obfuscated,
    }));
    const review = inspection.action === 'review';
    const strike = review ? 1 : 0;
    const run = async (db: PrismaTx) => {
      const item = await db.moderationItem.create({
        data: {
          entityType,
          entityId,
          field,
          userId,
          originalEnc,
          masked: inspection.text,
          detectors: { findings: detectors, action: inspection.action },
          score: Math.round(inspection.score),
          status: review ? 'pending' : 'masked',
          action: review ? null : 'mask',
        },
        select: { id: true },
      });
      if (userId) {
        await db.userViolation.create({
          data: {
            userId,
            moderationItemId: item.id,
            kind: 'contact_leak',
            strike,
            note: review ? 'Contact details held for review' : 'Contact details auto-masked',
            expiresAt: new Date(Date.now() + STRIKE_TTL_DAYS * 86_400_000),
          },
        });
        if (strike > 0) await db.creator.updateMany({ where: { userId }, data: { strikes: { increment: strike } } });
      }
      return item.id;
    };
    const itemId = tx ? await run(tx) : await this.prisma.$transaction((t) => run(t));
    if (userId) void this.warnUser(userId, review).catch((e: unknown) => this.logger.warn(`moderation notify failed: ${String(e)}`));
    return itemId;
  }

  async activeStrikes(userId: string): Promise<number> {
    const agg = await this.prisma.userViolation.aggregate({
      where: { userId, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      _sum: { strike: true },
    });
    return agg._sum.strike ?? 0;
  }

  async list(filter: ModerationListFilter) {
    const { page, pageSize, skip, take } = parsePage(filter);
    const where = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.entityType ? { entityType: filter.entityType } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.moderationItem.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.moderationItem.count({ where }),
    ]);
    const data = rows.map((r) => ({
      id: r.id,
      entityType: r.entityType,
      entityId: r.entityId,
      field: r.field,
      userId: r.userId,
      masked: r.masked,
      detectors: r.detectors,
      score: r.score,
      status: r.status,
      action: r.action,
      reviewerId: r.reviewerId,
      decidedAt: toIso(r.decidedAt),
      createdAt: r.createdAt.toISOString(),
    }));
    return toPage(data, total, page, pageSize);
  }

  async revealOriginal(id: string, actor: AuthUser): Promise<{ id: string; original: string }> {
    const item = await this.prisma.moderationItem.findUnique({ where: { id } });
    if (!item) throw AppError.notFound('Moderation item');
    const original = await this.crypto.decrypt(item.originalEnc);
    await this.audit.record({ actorId: actor.userId, action: 'moderation.reveal', entityType: 'moderation_item', entityId: id });
    return { id, original };
  }

  async resolve(id: string, action: ModerationAction, actor: AuthUser, note?: string) {
    const item = await this.prisma.moderationItem.findUnique({ where: { id } });
    if (!item) throw AppError.notFound('Moderation item');
    if (item.status !== 'pending' && item.status !== 'masked') {
      throw AppError.conflict('ALREADY_RESOLVED', 'This moderation item was already resolved');
    }
    const status = action === 'allow' ? 'allowed' : action === 'mask' ? 'masked' : 'struck';
    const original = action === 'allow' ? await this.crypto.decrypt(item.originalEnc) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.moderationItem.update({
        where: { id },
        data: { status, action, reviewerId: actor.userId, decidedAt: new Date() },
      });
      if (original !== null) await this.restoreField(tx, item.entityType, item.entityId, item.field, original);
      if (action === 'allow' && item.userId) {
        const v = await tx.userViolation.findMany({ where: { moderationItemId: id }, select: { id: true, strike: true } });
        const total = v.reduce((a, b) => a + b.strike, 0);
        await tx.userViolation.deleteMany({ where: { moderationItemId: id } });
        if (total > 0) await tx.creator.updateMany({ where: { userId: item.userId, strikes: { gte: total } }, data: { strikes: { decrement: total } } });
      }
      if (action === 'strike' && item.userId) {
        await tx.userViolation.create({
          data: {
            userId: item.userId,
            moderationItemId: id,
            kind: 'contact_leak',
            strike: 1,
            note: note ?? 'Strike confirmed by moderator',
            createdById: actor.userId,
            expiresAt: new Date(Date.now() + STRIKE_TTL_DAYS * 86_400_000),
          },
        });
        await tx.creator.updateMany({ where: { userId: item.userId }, data: { strikes: { increment: 1 } } });
      }
    });
    if (action === 'strike' && item.userId) await this.escalate(item.userId, actor);
    await this.audit.record({
      actorId: actor.userId,
      action: `moderation.${action}`,
      entityType: 'moderation_item',
      entityId: id,
      before: { status: item.status },
      after: { status, note: note ?? null },
    });
    return { id, status, action };
  }

  private async escalate(userId: string, actor: AuthUser): Promise<void> {
    const strikes = await this.activeStrikes(userId);
    if (strikes >= STRIKE_SUSPEND_THRESHOLD) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
      if (user && user.status === 'active') {
        await this.prisma.user.update({ where: { id: userId }, data: { status: 'suspended' } });
        await this.prisma.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: 'moderation_suspend' },
        });
        await this.audit.record({
          actorId: actor.userId,
          action: 'user.suspend',
          entityType: 'user',
          entityId: userId,
          after: { reason: 'contact_leak_strikes', strikes },
        });
        await this.notifications.notify(userId, {
          type: 'system',
          title: 'Account suspended',
          body: 'Your account was suspended for repeatedly sharing contact details. Contact support to appeal.',
        });
      }
    } else if (strikes >= STRIKE_RESTRICT_THRESHOLD) {
      await this.notifications.notify(userId, {
        type: 'system',
        title: 'Final warning',
        body: 'Sharing phone numbers, emails or social handles is not allowed. Further violations will suspend your account.',
      });
    }
  }

  private async warnUser(userId: string, review: boolean): Promise<void> {
    await this.notifications.notify(userId, {
      type: 'system',
      title: review ? 'Message held for review' : 'Contact details removed',
      body: review
        ? 'Your text looked like it contained contact details and was sent to our team for review.'
        : 'We removed contact details from your text. All communication stays on Velvet Pitch.',
    });
  }

  private async restoreField(tx: PrismaTx, entityType: string, entityId: string, field: string, value: string): Promise<void> {
    switch (entityType) {
      case MODERATION_ENTITY.application:
        await tx.application.updateMany({ where: { id: entityId }, data: { note: value, noteMasked: false } });
        return;
      case MODERATION_ENTITY.submission:
        await tx.applicationSubmission.updateMany({ where: { id: entityId }, data: { caption: value, captionMasked: false } });
        return;
      case MODERATION_ENTITY.campaign:
        if (field === 'guidelines') await tx.campaign.updateMany({ where: { id: entityId }, data: { guidelines: value, guidelinesMasked: false } });
        else if (field === 'title') await tx.campaign.updateMany({ where: { id: entityId }, data: { title: value } });
        return;
      case MODERATION_ENTITY.campaignDeliverable:
        await tx.campaignDeliverable.updateMany({ where: { id: entityId }, data: { label: value } });
        return;
      case MODERATION_ENTITY.campaignRequest:
        await tx.campaignRequest.updateMany({ where: { id: entityId }, data: { brief: value, briefMasked: false } });
        return;
      case MODERATION_ENTITY.creatorBio:
        await tx.creator.updateMany({ where: { id: entityId }, data: { bio: value } });
        return;
      case MODERATION_ENTITY.portfolio:
        if (field === 'title') await tx.portfolioItem.updateMany({ where: { id: entityId }, data: { title: value } });
        else if (field === 'brandName') await tx.portfolioItem.updateMany({ where: { id: entityId }, data: { brandName: value } });
        return;
      case MODERATION_ENTITY.brandProfile:
        if (field === 'about') await tx.brand.updateMany({ where: { id: entityId }, data: { about: value } });
        return;
      default:
        this.logger.warn(`No restore handler for ${entityType}.${field}`);
    }
  }
}
