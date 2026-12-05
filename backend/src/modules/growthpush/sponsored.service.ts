import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { BoostsService } from '../money/commerce/boosts.service.js';
import { subjectOf } from '../money/commerce/subject.js';
import { bookedPerDay, exhaustedToday, inventoryFor, trackPlacement, utcDay, type Placement } from './sponsored-inventory.js';

const DAY = 86_400_000;
const LABEL = 'Sponsored' as const;

@Injectable()
export class SponsoredService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly boosts: BoostsService,
  ) {}

  async inventory(kind: string, days: number) {
    const inv = await inventoryFor(this.prisma, kind);
    const booked = await bookedPerDay(this.prisma, kind, new Date(), days);
    return {
      kind,
      slotsPerDay: inv.slotsPerDay,
      impressionsPerSlotPerDay: inv.impressionsPerSlotPerDay,
      perViewerDailyCap: inv.perViewerDailyCap,
      days: booked.map((d) => ({ ...d, remaining: Math.max(0, inv.slotsPerDay - d.booked) })),
    };
  }

  private async capped(viewerId: string | undefined, boostId: string, cap: number): Promise<boolean> {
    if (!viewerId) return false;
    const key = this.redis.key('boost-cap', viewerId, boostId);
    const n = await this.redis.client.incr(key);
    if (n === 1) await this.redis.client.expire(key, 24 * 3600);
    return n > cap;
  }

  private async impression(boostId: string) {
    const date = utcDay();
    await this.prisma.boost.updateMany({ where: { id: boostId }, data: { impressions: { increment: 1 } } });
    await this.prisma.boostDaily.upsert({ where: { boostId_date: { boostId, date } }, create: { boostId, date, impressions: 1 }, update: { impressions: { increment: 1 } } });
    await trackPlacement(this.prisma, boostId, 'search', 'impressions');
  }

  async search(q: { q?: string; category?: string; limit: number }, viewerId?: string) {
    const now = new Date();
    const term = q.q?.trim();
    const active = { status: 'active', startsAt: { lte: now }, endsAt: { gt: now } } as const;
    const [cb, pb] = await Promise.all([
      this.prisma.boost.findMany({ where: { kind: 'campaign_boost', ...active }, orderBy: [{ bidGemsPerDay: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }], take: 50, select: { id: true, targetId: true } }),
      this.prisma.boost.findMany({ where: { kind: 'page_boost', ...active }, orderBy: [{ bidGemsPerDay: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }], take: 50, select: { id: true, targetId: true } }),
    ]);
    const campaigns = await this.prisma.campaign.findMany({
      where: {
        id: { in: cb.map((b) => b.targetId) },
        status: 'live',
        ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }, { brand: { name: { contains: term, mode: 'insensitive' } } }, { criteria: { categoryKey: { contains: term, mode: 'insensitive' } } }] } : {}),
        ...(q.category ? { criteria: { categoryKey: q.category } } : {}),
      },
      select: { id: true, title: true, coverUrl: true, criteria: { select: { categoryKey: true } }, brand: { select: { name: true, logoUrl: true } } },
    });
    const pages = await this.prisma.brandPage.findMany({
      where: {
        id: { in: pb.map((b) => b.targetId) },
        status: 'active',
        ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { categoryKey: { contains: term, mode: 'insensitive' } }] } : {}),
        ...(q.category ? { categoryKey: q.category } : {}),
      },
      select: { id: true, slug: true, name: true, logoUrl: true, categoryKey: true },
    });
    const cById = new Map(campaigns.map((c) => [c.id, c]));
    const pById = new Map(pages.map((p) => [p.id, p]));
    const cInv = await exhaustedToday(this.prisma, 'campaign_boost', cb.map((b) => b.id));
    const pInv = await exhaustedToday(this.prisma, 'page_boost', pb.map((b) => b.id));
    const outC = [];
    const seenC = new Set<string>();
    for (const b of cb) {
      if (outC.length >= q.limit) break;
      const c = cById.get(b.targetId);
      if (!c || seenC.has(c.id) || cInv.exhausted.has(b.id) || (await this.capped(viewerId, b.id, cInv.cap))) continue;
      seenC.add(c.id);
      await this.impression(b.id);
      outC.push({ boostId: b.id, label: LABEL, campaign: { id: c.id, title: c.title, coverUrl: c.coverUrl, category: c.criteria?.categoryKey ?? null, brand: { name: c.brand.name, logoUrl: c.brand.logoUrl } } });
    }
    const outP = [];
    const seenP = new Set<string>();
    for (const b of pb) {
      if (outP.length >= q.limit) break;
      const p = pById.get(b.targetId);
      if (!p || seenP.has(p.id) || pInv.exhausted.has(b.id) || (await this.capped(viewerId, b.id, pInv.cap))) continue;
      seenP.add(p.id);
      await this.impression(b.id);
      outP.push({ boostId: b.id, label: LABEL, page: { id: p.id, slug: p.slug, name: p.name, logoUrl: p.logoUrl, category: p.categoryKey } });
    }
    return { campaigns: outC, pages: outP };
  }

  async event(boostId: string, type: 'click' | 'conversion', placement: Placement, userId?: string) {
    const res = await this.boosts.recordEvent(boostId, type, userId);
    if (res.recorded) await trackPlacement(this.prisma, boostId, placement, type === 'click' ? 'clicks' : 'conversions');
    return res;
  }

  async results(user: AuthUser, range: '7d' | '30d' | '90d') {
    const s = subjectOf(user);
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    const since = utcDay(new Date(Date.now() - (days - 1) * DAY));
    const boosts = await this.prisma.boost.findMany({ where: { subjectType: s.subjectType, subjectId: s.subjectId, kind: { not: 'push_blast' }, endsAt: { gte: since } }, orderBy: { startsAt: 'desc' } });
    const ids = boosts.map((b) => b.id);
    const [daily, placements] = await Promise.all([
      this.prisma.boostDaily.findMany({ where: { boostId: { in: ids }, date: { gte: since } } }),
      this.prisma.sponsoredDaily.groupBy({ by: ['placement'], where: { boostId: { in: ids }, date: { gte: since } }, _sum: { impressions: true, clicks: true } }),
    ]);
    const byDate = new Map<string, { impressions: number; clicks: number }>();
    for (let i = 0; i < days; i++) byDate.set(new Date(since.getTime() + i * DAY).toISOString().slice(0, 10), { impressions: 0, clicks: 0 });
    for (const d of daily) {
      const k = d.date.toISOString().slice(0, 10);
      const cur = byDate.get(k);
      if (cur) {
        cur.impressions += d.impressions;
        cur.clicks += d.clicks;
      }
    }
    const ratio = (a: number, b: number) => (b ? Math.round((a / b) * 10000) / 100 : 0);
    const totals = boosts.reduce((t, b) => ({ impressions: t.impressions + b.impressions, clicks: t.clicks + b.clicks, conversions: t.conversions + b.conversions, gemsSpent: t.gemsSpent + b.gemsPaid - b.gemsRefunded }), { impressions: 0, clicks: 0, conversions: 0, gemsSpent: 0 });
    return {
      totals: { ...totals, ctr: ratio(totals.clicks, totals.impressions), cvr: ratio(totals.conversions, totals.clicks) },
      byPlacement: (['feed', 'search', 'suggested'] as const).map((p) => {
        const row = placements.find((x) => x.placement === p);
        return { placement: p, impressions: row?._sum.impressions ?? 0, clicks: row?._sum.clicks ?? 0 };
      }),
      boosts: boosts.map((b) => ({ id: b.id, kind: b.kind, targetName: b.targetName, status: b.status, impressions: b.impressions, clicks: b.clicks, conversions: b.conversions, ctr: ratio(b.clicks, b.impressions), gemsSpent: b.gemsPaid - b.gemsRefunded, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() })),
      daily: [...byDate.entries()].map(([date, v]) => ({ date, ...v })),
    };
  }

  async adminList() {
    return Promise.all(['campaign_boost', 'page_boost'].map(async (k) => {
      const i = await inventoryFor(this.prisma, k);
      return { kind: k, slotsPerDay: i.slotsPerDay, impressionsPerSlotPerDay: i.impressionsPerSlotPerDay, perViewerDailyCap: i.perViewerDailyCap, active: i.active };
    }));
  }

  async adminPut(kind: string, body: { slotsPerDay: number; impressionsPerSlotPerDay: number; perViewerDailyCap: number; active: boolean }) {
    const row = await this.prisma.sponsoredInventory.upsert({ where: { kind }, create: { kind, ...body }, update: body });
    return { kind: row.kind, slotsPerDay: row.slotsPerDay, impressionsPerSlotPerDay: row.impressionsPerSlotPerDay, perViewerDailyCap: row.perViewerDailyCap, active: row.active };
  }
}
