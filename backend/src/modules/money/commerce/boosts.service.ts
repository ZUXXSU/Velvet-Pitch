import { randomUUID } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { RedisService } from '../../../infra/redis/redis.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { BOOST_TARGET, type BoostKind } from './commerce.constants.js';
import { EntitlementsService, allows } from './entitlements.service.js';
import { LedgerService } from './ledger.service.js';
import { StoreService } from './store.service.js';
import { subjectOf, type Subject } from './subject.js';
import { assertInventory, exhaustedToday, trackPlacement } from '../../growthpush/sponsored-inventory.js';

const DAY = 86_400_000;
const PUSH_BRAND_WINDOW_MS = DAY;
const PUSH_CREATOR_MAX_PER_WEEK = 2;

export interface CreateBoostBody {
  kind: BoostKind;
  targetId: string;
  days?: number;
  category?: string;
  city?: string;
  pricing?: 'fixed' | 'auction';
  bidGemsPerDay?: number;
  source: 'gems' | 'plan';
  startsAt?: string;
}

type BoostRow = Prisma.BoostGetPayload<object>;

export function boostCost(product: { pricing: string; gemsPerDay: number; minBidGemsPerDay: number | null }, days: number, bid?: number): { perDay: number; total: number } {
  const perDay = product.pricing === 'auction' ? Math.max(bid ?? product.minBidGemsPerDay ?? product.gemsPerDay, product.minBidGemsPerDay ?? 0) : product.gemsPerDay;
  return { perDay, total: perDay * Math.max(1, days) };
}

export function unusedShare(total: number, startsAt: Date, endsAt: Date, now: Date): number {
  if (now <= startsAt) return total;
  if (now >= endsAt) return 0;
  return Math.floor((total * (endsAt.getTime() - now.getTime())) / (endsAt.getTime() - startsAt.getTime()));
}

export function interleave<T>(organic: T[], sponsored: T[], positions: number[]): T[] {
  const out = [...organic];
  let k = 0;
  for (const pos of positions) {
    if (k >= sponsored.length) break;
    if (pos > out.length) break;
    out.splice(pos, 0, sponsored[k++]!);
  }
  return out;
}

@Injectable()
export class BoostsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly ledger: LedgerService,
    private readonly entitlements: EntitlementsService,
    private readonly store: StoreService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.store.onBundlePaid(async (tx, order, item) => {
      const s = { subjectType: order.subjectType as Subject['subjectType'], subjectId: order.subjectId };
      for (const [i, b] of (item.extras?.boosts ?? []).entries()) {
        const product = await tx.boostProduct.findUnique({ where: { kind: b.kind } });
        if (!product) continue;
        const value = product.gemsPerDay * b.days;
        await this.ledger.creditPromo(tx, s, value, 'bundle', `${item.itemName}: ${product.name} ${b.days}d`, `order:${order.id}:bundle:${i}`, 180);
      }
    });
  }

  async products() {
    const rows = await this.prisma.boostProduct.findMany({ where: { active: true }, orderBy: { kind: 'asc' } });
    return rows.map((p) => ({ kind: p.kind, name: p.name, durations: p.durations, pricing: p.pricing, gemsPerDay: p.gemsPerDay, minBidGemsPerDay: p.minBidGemsPerDay, slotsPerSegment: p.slotsPerSegment, active: p.active }));
  }

  private async target(user: AuthUser, kind: BoostKind, targetId: string): Promise<{ type: 'campaign' | 'page' | 'creator'; name: string; category: string | null; city: string | null }> {
    const type = BOOST_TARGET[kind];
    if (type === 'creator') {
      if (user.kind !== 'creator' || user.creatorId !== targetId) throw AppError.forbidden('You can only spotlight your own profile');
      const c = await this.prisma.creator.findUniqueOrThrow({ where: { id: targetId }, select: { name: true, categoryKey: true, city: true } });
      return { type, name: c.name, category: c.categoryKey, city: c.city ?? null };
    }
    if (user.kind !== 'brand_member' || !user.brandId) throw AppError.forbidden('Brand workspace access only');
    if (type === 'page') {
      const link = await this.prisma.brandPageAccount.findUnique({ where: { pageId_brandId: { pageId: targetId, brandId: user.brandId } }, select: { role: true, page: { select: { name: true, categoryKey: true, status: true } } } });
      if (!link || link.role === 'analyst' || link.page.status !== 'active') throw AppError.notFound('Page');
      return { type, name: link.page.name, category: link.page.categoryKey, city: null };
    }
    const c = await this.prisma.campaign.findFirst({ where: { id: targetId, brandId: user.brandId, deletedAt: null }, select: { title: true, status: true, criteria: { select: { categoryKey: true } }, brand: { select: { city: true } } } });
    if (!c) throw AppError.notFound('Campaign');
    if (c.status !== 'live') throw AppError.conflict('CAMPAIGN_NOT_LIVE', 'Only live campaigns can be boosted');
    return { type, name: c.title, category: c.criteria?.categoryKey ?? null, city: c.brand.city ?? null };
  }

  toDto(b: BoostRow) {
    return {
      id: b.id,
      kind: b.kind,
      target: { type: b.targetType, id: b.targetId, name: b.targetName },
      status: b.status,
      segment: { category: b.category ?? null, city: b.city ?? null },
      pricing: b.pricing,
      bidGemsPerDay: b.bidGemsPerDay ?? null,
      gemsPaid: b.gemsPaid,
      gemsRefunded: b.gemsRefunded,
      source: b.source,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
      impressions: b.impressions,
      clicks: b.clicks,
      conversions: b.conversions,
    };
  }

  async create(user: AuthUser, body: CreateBoostBody) {
    const s = subjectOf(user);
    const product = await this.prisma.boostProduct.findUnique({ where: { kind: body.kind } });
    if (!product || !product.active) throw AppError.notFound('Boost product');
    const isPush = body.kind === 'push_blast';
    const days = isPush ? 1 : (body.days ?? 0);
    if (!isPush && !product.durations.includes(days)) throw AppError.badRequest('VALIDATION_FAILED', `Choose one of ${product.durations.join(', ')} days`);
    const target = await this.target(user, body.kind, body.targetId);
    const pricing = product.pricing === 'auction' && body.pricing !== 'fixed' ? 'auction' : 'fixed';
    const cost = boostCost({ ...product, pricing }, days, body.bidGemsPerDay);
    if (isPush) await this.assertPushAllowed(s);
    if (body.source === 'plan') {
      const { entitlements } = await this.entitlements.forSubject(s);
      const usage = await this.entitlements.usage(s);
      const key = isPush ? 'pushBlastsPerMonth' : body.kind === 'carousel_slot' ? 'carouselSlotsPerMonth' : 'boostsIncludedPerMonth';
      const used = isPush ? usage.pushBlastsUsedThisMonth : usage.boostsUsedThisMonth;
      if (!allows(entitlements[key], used + 1)) {
        const paywall = await this.entitlements.paywall(user, key, used + 1);
        throw new AppError('ENTITLEMENT_REQUIRED', 'Your plan has no boosts left this month', 402, paywall as unknown as Record<string, unknown>);
      }
    }
    const startsAt = body.startsAt ? new Date(body.startsAt) : new Date();
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now() - 60_000) throw AppError.badRequest('VALIDATION_FAILED', 'startsAt must be now or in the future');
    const endsAt = new Date(startsAt.getTime() + days * DAY);
    await assertInventory(this.prisma, body.kind, startsAt, endsAt);
    const category = body.category ?? target.category;
    const city = body.city ?? null;
    const id = randomUUID();
    const gems = body.source === 'gems' ? cost.total : 0;
    const status = startsAt.getTime() > Date.now() + 60_000 ? 'scheduled' : 'active';
    await this.prisma.$transaction(async (tx) => {
      if (gems > 0) await this.ledger.spend(tx, s, gems, `${product.name}: ${target.name}`, `boost:${id}`, 'boost_escrow', id);
      await tx.boost.create({
        data: { id, kind: body.kind, targetType: target.type, targetId: body.targetId, targetName: target.name, subjectType: s.subjectType, subjectId: s.subjectId, createdById: user.userId, category, city, pricing, bidGemsPerDay: pricing === 'auction' ? cost.perDay : null, gemsPaid: gems, source: body.source, status, startsAt, endsAt },
      });
    });
    if (pricing === 'auction') await this.rankSegment(body.kind, category, city);
    let recipients: number | undefined;
    if (isPush) recipients = await this.sendPush(id, target, category, city);
    await this.audit.record({ actorId: user.userId, action: 'boost.create', entityType: 'boost', entityId: id, data: { kind: body.kind, gems, source: body.source } });
    const row = await this.prisma.boost.findUniqueOrThrow({ where: { id } });
    return { ...this.toDto(row), ...(recipients !== undefined ? { recipients } : {}) };
  }

  private async assertPushAllowed(s: Subject) {
    const recent = await this.prisma.boost.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, kind: 'push_blast', createdAt: { gte: new Date(Date.now() - PUSH_BRAND_WINDOW_MS) } } });
    if (recent) throw new AppError('PUSH_LIMIT', 'You can send one push blast every 24 hours', 429);
  }

  private async sendPush(boostId: string, target: { name: string }, category: string | null, city: string | null): Promise<number> {
    const creators = await this.prisma.creator.findMany({
      where: { isTest: false, status: 'active', terminatedAt: null, ...(category ? { categoryKey: category } : {}), ...(city ? { city } : {}) },
      select: { userId: true },
      take: 2000,
    });
    const optedOut = new Set(
      (await this.prisma.userSetting.findMany({ where: { userId: { in: creators.map((c) => c.userId) } }, select: { userId: true, data: true } }).catch(() => [] as { userId: string; data: unknown }[]))
        .filter((r) => (r.data as { marketingPush?: boolean } | null)?.marketingPush === false)
        .map((r) => r.userId),
    );
    let sent = 0;
    for (const c of creators) {
      if (optedOut.has(c.userId)) continue;
      const key = this.redis.key('push-blast', c.userId);
      const n = await this.redis.client.incr(key);
      if (n === 1) await this.redis.client.expire(key, 7 * 24 * 3600);
      if (n > PUSH_CREATOR_MAX_PER_WEEK) continue;
      await this.notifications.notify(c.userId, { type: 'new_campaign', title: 'New campaign for you', body: `${target.name} is looking for creators like you.`, deepLink: `/campaigns`, data: { boostId, category: 'marketing' } });
      sent++;
    }
    await this.prisma.boost.update({ where: { id: boostId }, data: { impressions: sent, status: 'ended', meta: { recipients: sent } } });
    return sent;
  }

  async rankSegment(kind: string, category: string | null, city: string | null): Promise<void> {
    const product = await this.prisma.boostProduct.findUnique({ where: { kind } });
    if (!product) return;
    const now = new Date();
    const rows = await this.prisma.boost.findMany({
      where: { kind, category, city, pricing: 'auction', status: { in: ['active', 'queued'] }, startsAt: { lte: now }, endsAt: { gt: now } },
      orderBy: [{ bidGemsPerDay: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }],
      select: { id: true, status: true },
    });
    const winners = new Set(rows.slice(0, product.slotsPerSegment).map((r) => r.id));
    for (const r of rows) {
      const next = winners.has(r.id) ? 'active' : 'queued';
      if (r.status !== next) await this.prisma.boost.update({ where: { id: r.id }, data: { status: next } });
    }
  }

  async list(user: AuthUser, status?: string) {
    const s = subjectOf(user);
    const rows = await this.prisma.boost.findMany({ where: { subjectType: s.subjectType, subjectId: s.subjectId, ...(status ? { status } : {}) }, orderBy: { createdAt: 'desc' }, take: 100 });
    return { data: rows.map((b) => this.toDto(b)) };
  }

  private async owned(user: AuthUser, id: string): Promise<BoostRow> {
    const s = subjectOf(user);
    const b = await this.prisma.boost.findFirst({ where: { id, subjectType: s.subjectType, subjectId: s.subjectId } });
    if (!b) throw AppError.notFound('Boost');
    return b;
  }

  async cancel(user: AuthUser, id: string) {
    const b = await this.owned(user, id);
    if (!['active', 'queued', 'scheduled'].includes(b.status)) throw AppError.conflict('NOT_CANCELABLE', 'This boost already ended');
    await this.finish(b, 'canceled');
    return this.toDto(await this.prisma.boost.findUniqueOrThrow({ where: { id } }));
  }

  private async finish(b: BoostRow, status: 'ended' | 'canceled', now = new Date()) {
    const s = { subjectType: b.subjectType as Subject['subjectType'], subjectId: b.subjectId };
    const remaining = b.gemsPaid - b.gemsReleased - b.gemsRefunded;
    const refund = status === 'canceled' ? Math.min(remaining, unusedShare(b.gemsPaid, b.startsAt, b.endsAt, now)) : 0;
    const release = remaining - refund;
    await this.prisma.$transaction(async (tx) => {
      if (refund > 0) await this.ledger.refundSpend(tx, s, refund, 'boost_escrow', `Refund: unused boost ${b.targetName}`, `boost:${b.id}:refund`);
      if (release > 0) await this.ledger.release(tx, release, `boost:${b.id}:release:final`, `Boost ${b.targetName}`);
      await tx.boost.update({ where: { id: b.id }, data: { status, gemsRefunded: { increment: refund }, gemsReleased: { increment: release }, ...(status === 'canceled' ? { endsAt: now < b.endsAt ? now : b.endsAt } : {}) } });
    });
    if (b.pricing === 'auction') await this.rankSegment(b.kind, b.category, b.city);
  }

  async tick(now = new Date()): Promise<{ started: number; ended: number; released: number }> {
    const started = await this.prisma.boost.updateMany({ where: { status: 'scheduled', startsAt: { lte: now } }, data: { status: 'active' } });
    const expired = await this.prisma.boost.findMany({ where: { status: { in: ['active', 'queued'] }, endsAt: { lte: now } }, take: 500 });
    for (const b of expired) await this.finish(b, b.status === 'queued' ? 'canceled' : 'ended', now);
    const active = await this.prisma.boost.findMany({ where: { status: 'active', gemsPaid: { gt: 0 } }, take: 1000 });
    let released = 0;
    for (const b of active) {
      const due = b.gemsPaid - unusedShare(b.gemsPaid, b.startsAt, b.endsAt, now) - b.gemsReleased;
      if (due <= 0) continue;
      await this.prisma.$transaction(async (tx) => {
        await this.ledger.release(tx, due, `boost:${b.id}:release:${now.toISOString().slice(0, 13)}`, `Boost ${b.targetName}`);
        await tx.boost.update({ where: { id: b.id }, data: { gemsReleased: { increment: due } } });
      });
      released += due;
    }
    const segments = await this.prisma.boost.findMany({ where: { pricing: 'auction', status: { in: ['active', 'queued'] } }, distinct: ['kind', 'category', 'city'], select: { kind: true, category: true, city: true } });
    for (const sg of segments) await this.rankSegment(sg.kind, sg.category, sg.city);
    return { started: started.count, ended: expired.length, released };
  }

  async analytics(user: AuthUser, id: string) {
    const b = await this.owned(user, id);
    const daily = await this.prisma.boostDaily.findMany({ where: { boostId: id }, orderBy: { date: 'asc' } });
    const spent = b.gemsPaid - b.gemsRefunded;
    return {
      boost: this.toDto(b),
      totals: {
        impressions: b.impressions,
        clicks: b.clicks,
        conversions: b.conversions,
        ctr: b.impressions ? Math.round((b.clicks / b.impressions) * 10000) / 100 : 0,
        cvr: b.clicks ? Math.round((b.conversions / b.clicks) * 10000) / 100 : 0,
        gemsSpent: spent,
        costPerClickGems: b.clicks ? Math.round((spent / b.clicks) * 100) / 100 : null,
      },
      daily: daily.map((d) => ({ date: d.date.toISOString().slice(0, 10), impressions: d.impressions, clicks: d.clicks, conversions: d.conversions })),
    };
  }

  private async bump(boostId: string, type: 'impressions' | 'clicks' | 'conversions', n = 1) {
    const date = new Date(new Date().toISOString().slice(0, 10));
    await this.prisma.boost.updateMany({ where: { id: boostId }, data: { [type]: { increment: n } } });
    await this.prisma.boostDaily.upsert({ where: { boostId_date: { boostId, date } }, create: { boostId, date, [type]: n }, update: { [type]: { increment: n } } });
  }

  async recordEvent(boostId: string, type: 'click' | 'conversion', userId?: string) {
    const b = await this.prisma.boost.findUnique({ where: { id: boostId }, select: { id: true } });
    if (!b) throw AppError.notFound('Boost');
    if (type === 'click') {
      await this.bump(boostId, 'clicks');
      if (userId) await this.redis.client.set(this.redis.key('boost-click', userId, boostId), '1', 'EX', 24 * 3600);
    } else {
      if (userId) {
        const key = this.redis.key('boost-conv', userId, boostId);
        if (!(await this.redis.client.set(key, '1', 'EX', 24 * 3600, 'NX'))) return { recorded: false };
      }
      await this.bump(boostId, 'conversions');
    }
    return { recorded: true };
  }

  async autoConversion(userId: string, targetType: 'campaign' | 'page', targetId: string): Promise<void> {
    const boosts = await this.prisma.boost.findMany({ where: { targetType, targetId, status: { in: ['active', 'ended'] }, endsAt: { gt: new Date(Date.now() - DAY) } }, select: { id: true } });
    for (const b of boosts) {
      if (await this.redis.client.exists(this.redis.key('boost-click', userId, b.id))) await this.recordEvent(b.id, 'conversion', userId);
    }
  }

  async sponsoredCampaignIds(opts: { viewerId?: string; category?: string; limit: number }): Promise<{ campaignId: string; boostId: string }[]> {
    const now = new Date();
    const rows = await this.prisma.boost.findMany({
      where: { kind: 'campaign_boost', status: 'active', startsAt: { lte: now }, endsAt: { gt: now }, ...(opts.category ? { OR: [{ category: opts.category }, { category: null }] } : {}) },
      orderBy: [{ bidGemsPerDay: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: opts.limit * 3,
      select: { id: true, targetId: true },
    });
    const out: { campaignId: string; boostId: string }[] = [];
    const inv = await exhaustedToday(this.prisma, 'campaign_boost', rows.map((r) => r.id));
    for (const r of rows) {
      if (out.length >= opts.limit) break;
      if (inv.exhausted.has(r.id)) continue;
      if (opts.viewerId) {
        const key = this.redis.key('boost-cap', opts.viewerId, r.id);
        const n = await this.redis.client.incr(key);
        if (n === 1) await this.redis.client.expire(key, 24 * 3600);
        if (n > inv.cap) continue;
      }
      out.push({ campaignId: r.targetId, boostId: r.id });
    }
    for (const o of out) await this.bump(o.boostId, 'impressions');
    for (const o of out) await trackPlacement(this.prisma, o.boostId, 'feed', 'impressions');
    return out;
  }

  async flags(campaignIds: string[]): Promise<Map<string, { urgent: boolean; featured: boolean }>> {
    const now = new Date();
    const rows = await this.prisma.boost.findMany({ where: { targetType: 'campaign', targetId: { in: campaignIds }, kind: { in: ['urgent_tag', 'featured_badge'] }, status: 'active', endsAt: { gt: now } }, select: { targetId: true, kind: true } });
    const m = new Map<string, { urgent: boolean; featured: boolean }>();
    for (const r of rows) {
      const cur = m.get(r.targetId) ?? { urgent: false, featured: false };
      if (r.kind === 'urgent_tag') cur.urgent = true;
      if (r.kind === 'featured_badge') cur.featured = true;
      m.set(r.targetId, cur);
    }
    return m;
  }

  async boostedPageIds(limit: number): Promise<{ pageId: string; boostId: string }[]> {
    const now = new Date();
    const rows = await this.prisma.boost.findMany({ where: { kind: 'page_boost', status: 'active', startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { createdAt: 'asc' }, take: limit, select: { id: true, targetId: true } });
    for (const r of rows) await this.bump(r.id, 'impressions');
    for (const r of rows) await trackPlacement(this.prisma, r.id, 'suggested', 'impressions');
    return rows.map((r) => ({ pageId: r.targetId, boostId: r.id }));
  }

  async spotlightCreatorIds(limit: number): Promise<string[]> {
    const now = new Date();
    const rows = await this.prisma.boost.findMany({ where: { kind: 'creator_spotlight', status: 'active', endsAt: { gt: now } }, take: limit, select: { id: true, targetId: true } });
    for (const r of rows) await this.bump(r.id, 'impressions');
    return rows.map((r) => r.targetId);
  }

  async carousel(publicUrl: string) {
    const now = new Date();
    const rows = await this.prisma.boost.findMany({ where: { kind: 'carousel_slot', status: 'active', startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: [{ bidGemsPerDay: { sort: 'desc', nulls: 'last' } }], take: 5 });
    const campaigns = await this.prisma.campaign.findMany({ where: { id: { in: rows.map((r) => r.targetId) } }, select: { id: true, title: true, coverUrl: true, criteria: { select: { categoryKey: true } } } });
    const byId = new Map(campaigns.map((c) => [c.id, c]));
    for (const r of rows) await this.bump(r.id, 'impressions');
    return rows
      .filter((r) => byId.has(r.targetId))
      .map((r) => {
        const c = byId.get(r.targetId)!;
        return { boostId: r.id, kind: r.kind, title: c.title, imageUrl: c.coverUrl ?? `${publicUrl.replace(/\/$/, '')}/images/covers/${c.criteria?.categoryKey ?? 'lifestyle'}.png`, target: { type: 'campaign', id: c.id } };
      });
  }
}
