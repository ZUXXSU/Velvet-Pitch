import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { requireBrand, requireCreator } from '../access.js';
import { ModerationService } from '../moderation/moderation.service.js';
import type { BrandReviewBody, CreatorReviewBody } from './trust.schemas.js';

export type ReviewDirection = 'creator_to_brand' | 'brand_to_creator';
export const REVEAL_AFTER_DAYS = 14;
const DAY = 86_400_000;
const RECIPROCAL_WINDOW_DAYS = 180;
const RECIPROCAL_MIN_PAIRS = 3;
const RECIPROCAL_MIN_SCORE = 4.5;

export function overallOf(scores: Record<string, number>): number {
  const v = Object.values(scores);
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100;
}

export function dealWeight(grossPaise: number | null | undefined): number {
  if (!grossPaise || grossPaise <= 0) return 1;
  return Math.max(1, grossPaise / 100_000);
}

export function weightedAverage(rows: { overall: number; weight: number }[]): { average: number | null; count: number } {
  if (!rows.length) return { average: null, count: 0 };
  const w = rows.reduce((a, r) => a + r.weight, 0);
  return { average: Math.round((rows.reduce((a, r) => a + r.overall * r.weight, 0) / w) * 100) / 100, count: rows.length };
}

type ReviewRow = Prisma.ReviewGetPayload<object>;

export const VISIBLE_REVIEW: Prisma.ReviewWhereInput = { revealedAt: { not: null }, removedAt: null, hiddenAt: null };

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly moderation: ModerationService,
  ) {}

  async revealDue(): Promise<number> {
    const cutoff = new Date(Date.now() - REVEAL_AFTER_DAYS * DAY);
    const res = await this.prisma.review.updateMany({ where: { revealedAt: null, createdAt: { lt: cutoff } }, data: { revealedAt: new Date() } });
    return res.count;
  }

  private async toDto(rows: ReviewRow[]) {
    const apps = await this.prisma.application.findMany({
      where: { id: { in: rows.map((r) => r.applicationId) } },
      select: { id: true, campaign: { select: { id: true, title: true, brand: { select: { name: true, logoUrl: true } } } }, creator: { select: { name: true, avatarUrl: true } } },
    });
    const byId = new Map(apps.map((a) => [a.id, a]));
    return rows.map((r) => {
      const a = byId.get(r.applicationId);
      const reviewer = r.direction === 'creator_to_brand' ? { name: a?.creator.name ?? 'Creator', avatarUrl: a?.creator.avatarUrl ?? null } : { name: a?.campaign.brand.name ?? 'Brand', avatarUrl: a?.campaign.brand.logoUrl ?? null };
      return {
        id: r.id,
        direction: r.direction as ReviewDirection,
        applicationId: r.applicationId,
        campaign: { id: a?.campaign.id ?? '', title: a?.campaign.title ?? '' },
        scores: r.scores as Record<string, number>,
        overall: r.overall,
        text: r.text ?? null,
        reply: r.replyText ? { text: r.replyText, at: r.replyAt?.toISOString() ?? null } : null,
        revealed: Boolean(r.revealedAt),
        revealedAt: r.revealedAt?.toISOString() ?? null,
        flagged: r.flagged ?? null,
        reviewer,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  private async application(id: string) {
    const app = await this.prisma.application.findUnique({
      where: { id },
      select: { id: true, status: true, creatorId: true, campaign: { select: { brandId: true, type: true, budgetPaise: true, slots: true } }, payout: { select: { grossPaise: true } } },
    });
    if (!app) throw AppError.notFound('Application');
    return app;
  }

  private sideOf(user: AuthUser, app: Awaited<ReturnType<ReviewsService['application']>>): ReviewDirection {
    if (user.kind === 'creator') {
      if (requireCreator(user) !== app.creatorId) throw AppError.notFound('Application');
      return 'creator_to_brand';
    }
    if (requireBrand(user).brandId !== app.campaign.brandId) throw AppError.notFound('Application');
    return 'brand_to_creator';
  }

  async status(user: AuthUser, applicationId: string) {
    await this.revealDue();
    const app = await this.application(applicationId);
    const side = this.sideOf(user, app);
    const rows = await this.prisma.review.findMany({ where: { applicationId } });
    const mine = rows.find((r) => r.direction === side);
    const theirs = rows.find((r) => r.direction !== side);
    const [mineDto] = mine ? await this.toDto([mine]) : [];
    const [theirsDto] = theirs && theirs.revealedAt && !theirs.removedAt ? await this.toDto([theirs]) : [];
    return { eligible: app.status === 'completed' && !mine, mine: mineDto ?? null, theirs: theirsDto ?? (theirs ? { submitted: true } : null) };
  }

  async submit(user: AuthUser, applicationId: string, body: CreatorReviewBody | BrandReviewBody, ip?: string) {
    const app = await this.application(applicationId);
    const direction = this.sideOf(user, app);
    if (app.status !== 'completed') throw new AppError('NOT_COMPLETED', 'You can rate only after the campaign is completed', 422);
    const { text, ...scores } = body;
    const gross = app.payout ? Number(app.payout.grossPaise) : app.campaign.type === 'paid' && app.campaign.budgetPaise ? Number(app.campaign.budgetPaise) / Math.max(1, app.campaign.slots) : 0;
    const id = randomUUID();
    try {
      await this.prisma.review.create({
        data: {
          id,
          applicationId,
          direction,
          reviewerUserId: user.userId,
          brandId: app.campaign.brandId,
          creatorId: app.creatorId,
          scores,
          overall: overallOf(scores as Record<string, number>),
          weight: dealWeight(gross),
          text: text ? this.moderation.inspect(text).text : null,
        },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw AppError.conflict('ALREADY_REVIEWED', 'You already rated this collaboration');
      throw err;
    }
    const other = await this.prisma.review.findFirst({ where: { applicationId, direction: { not: direction } }, select: { id: true } });
    if (other) {
      await this.prisma.review.updateMany({ where: { applicationId, revealedAt: null }, data: { revealedAt: new Date() } });
      await this.flagReciprocal(app.campaign.brandId, app.creatorId);
    }
    await this.audit.record({ actorId: user.userId, action: 'review.create', entityType: 'review', entityId: id, ip, data: { applicationId, direction } });
    return (await this.toDto([await this.prisma.review.findUniqueOrThrow({ where: { id } })]))[0]!;
  }

  async flagReciprocal(brandId: string, creatorId: string): Promise<boolean> {
    const since = new Date(Date.now() - RECIPROCAL_WINDOW_DAYS * DAY);
    const rows = await this.prisma.review.findMany({ where: { brandId, creatorId, createdAt: { gte: since }, removedAt: null }, select: { id: true, applicationId: true, direction: true, overall: true } });
    const byApp = new Map<string, typeof rows>();
    for (const r of rows) byApp.set(r.applicationId, [...(byApp.get(r.applicationId) ?? []), r]);
    const pairs = [...byApp.values()].filter((p) => p.length === 2 && p.every((r) => r.overall >= RECIPROCAL_MIN_SCORE));
    if (pairs.length < RECIPROCAL_MIN_PAIRS) return false;
    const ids = pairs.flat().map((r) => r.id);
    const res = await this.prisma.review.updateMany({ where: { id: { in: ids }, flagged: null }, data: { flagged: 'reciprocal' } });
    if (res.count) await this.audit.record({ action: 'review.flag_reciprocal', entityType: 'brand', entityId: brandId, data: { creatorId, reviews: ids.length } });
    return true;
  }

  async reply(user: AuthUser, reviewId: string, text: string) {
    const r = await this.prisma.review.findFirst({ where: { id: reviewId, removedAt: null } });
    if (!r) throw AppError.notFound('Review');
    const allowed = r.direction === 'creator_to_brand' ? user.kind === 'brand_member' && user.brandId === r.brandId : user.kind === 'creator' && user.creatorId === r.creatorId;
    if (!allowed) throw AppError.notFound('Review');
    if (!r.revealedAt) throw AppError.conflict('NOT_REVEALED', 'You can reply once the review is revealed');
    if (r.replyText) throw AppError.conflict('REPLY_EXISTS', 'You already replied to this review');
    const updated = await this.prisma.review.update({ where: { id: reviewId }, data: { replyText: this.moderation.inspect(text).text, replyAt: new Date() } });
    await this.notifications.notify(r.reviewerUserId, { type: 'system', title: 'New reply to your review', body: 'The other side replied to your rating.', deepLink: '/reviews' });
    return (await this.toDto([updated]))[0]!;
  }

  private async cursorList(where: Prisma.ReviewWhereInput, query: { cursor?: string; limit: number }) {
    await this.revealDue();
    const rows = await this.prisma.review.findMany({
      where: { AND: [where, VISIBLE_REVIEW, ...(query.cursor ? [{ id: { lt: query.cursor } }] : [])] },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { data: await this.toDto(items), meta: { nextCursor: more ? (items[items.length - 1]?.id ?? null) : null, limit: query.limit } };
  }

  async pageReviews(slug: string, query: { cursor?: string; limit: number }) {
    const page = await this.prisma.brandPage.findFirst({ where: { slug: slug.toLowerCase(), deletedAt: null, status: 'active' }, select: { accounts: { where: { role: 'owner' }, select: { brandId: true } } } });
    if (!page) throw AppError.notFound('Page');
    return this.cursorList({ direction: 'creator_to_brand', brandId: { in: page.accounts.map((a) => a.brandId) } }, query);
  }

  async creatorReviews(user: AuthUser, creatorId: string, query: { cursor?: string; limit: number }) {
    if (user.kind === 'creator' && user.creatorId !== creatorId) throw AppError.forbidden('You can only view your own reviews');
    const c = await this.prisma.creator.findFirst({ where: { id: creatorId, terminatedAt: null }, select: { id: true } });
    if (!c) throw AppError.notFound('Creator');
    const [list, rating] = await Promise.all([this.cursorList({ direction: 'brand_to_creator', creatorId }, query), this.aggregateForCreator(creatorId)]);
    return { ...list, rating };
  }

  async publicCreatorReviews(creatorId: string, query: { cursor?: string; limit: number }) {
    const [list, rating] = await Promise.all([this.cursorList({ direction: 'brand_to_creator', creatorId }, query), this.aggregateForCreator(creatorId)]);
    return { ...list, rating };
  }

  async aggregateForBrands(brandIds: string[]) {
    if (!brandIds.length) return { average: null, count: 0 };
    const rows = await this.prisma.review.findMany({ where: { ...VISIBLE_REVIEW, direction: 'creator_to_brand', brandId: { in: brandIds } }, select: { overall: true, weight: true } });
    return weightedAverage(rows);
  }

  async aggregateForCreator(creatorId: string) {
    const rows = await this.prisma.review.findMany({ where: { ...VISIBLE_REVIEW, direction: 'brand_to_creator', creatorId }, select: { overall: true, weight: true } });
    return weightedAverage(rows);
  }

  async adminList(query: { flagged?: string; removed?: string; page?: number; pageSize?: number }) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.ReviewWhereInput = {
      ...(query.flagged ? { flagged: query.flagged } : {}),
      ...(query.removed === 'true' ? { removedAt: { not: null } } : query.removed === 'false' ? { removedAt: null } : {}),
    };
    const [rows, total] = await Promise.all([this.prisma.review.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: pageSize }), this.prisma.review.count({ where })]);
    const dtos = await this.toDto(rows);
    return toPage(
      dtos.map((d, i) => ({ ...d, brandId: rows[i]!.brandId, creatorId: rows[i]!.creatorId, removedAt: rows[i]!.removedAt?.toISOString() ?? null, hiddenAt: rows[i]!.hiddenAt?.toISOString() ?? null })),
      total,
      page,
      pageSize,
    );
  }

  async remove(admin: AuthUser, id: string, reason: string, ip?: string) {
    const res = await this.prisma.review.updateMany({ where: { id, removedAt: null }, data: { removedAt: new Date(), removedReason: reason } });
    if (!res.count) throw AppError.notFound('Review');
    await this.audit.record({ actorId: admin.userId, action: 'review.remove', entityType: 'review', entityId: id, ip, data: { reason } });
    return { removed: true as const };
  }
}
