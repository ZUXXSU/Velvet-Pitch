import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand } from '../marketplace/access.js';
import { DocumentsService } from '../money/documents/documents.service.js';
import type { RoiExportBody } from './brandtools.schemas.js';

type Range = '30d' | '90d' | '12m';
const RANGE_DAYS: Record<Range, number> = { '30d': 30, '90d': 90, '12m': 365 };
const MIN_BENCH_BRANDS = 3;

export interface RoiTotals {
  spendPaise: number;
  reach: number;
  impressions: number;
  engagement: number;
  posts: number;
  creators: number;
  cpePaise: number | null;
  cpmReachPaise: number | null;
  engagementRate: number;
}

interface Raw { spend: number; reach: number; impressions: number; engagement: number; posts: number; creators: number }

const ratio = (a: number, b: number) => (b > 0 ? Math.round(a / b) : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const rupees = (p: number) => (p / 100).toFixed(2);

function totalsOf(r: Raw): RoiTotals {
  return {
    spendPaise: r.spend,
    reach: r.reach,
    impressions: r.impressions,
    engagement: r.engagement,
    posts: r.posts,
    creators: r.creators,
    cpePaise: ratio(r.spend, r.engagement),
    cpmReachPaise: ratio(r.spend * 1000, r.reach),
    engagementRate: r.reach > 0 ? Math.round((r.engagement / r.reach) * 10000) / 100 : 0,
  };
}

@Injectable()
export class RoiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
  ) {}

  async brand(user: AuthUser, range: Range) {
    const actor = requireBrand(user);
    const since = new Date(Date.now() - RANGE_DAYS[range] * 86_400_000);
    const brand = await this.prisma.brand.findUniqueOrThrow({ where: { id: actor.brandId }, select: { categoryKey: true } });
    const campaigns = await this.prisma.campaign.findMany({ where: { brandId: actor.brandId, deletedAt: null, status: { not: 'draft' } }, select: { id: true, title: true, status: true }, orderBy: { createdAt: 'desc' } });
    const ids = campaigns.map((c) => c.id);
    const [perCampaign, timeline, posts] = await Promise.all([this.rawByCampaign(ids, since), this.timeline(ids, since), this.postStats(ids, since)]);
    const all = this.sum([...perCampaign.values()]);
    all.posts = posts.length;
    all.creators = new Set(posts.map((p) => p.creatorId)).size;
    const totals = totalsOf(all);
    return {
      range,
      totals,
      timeline,
      campaigns: campaigns.map((c) => ({ id: c.id, title: c.title, status: c.status, totals: totalsOf(perCampaign.get(c.id) ?? this.empty()) })),
      ...this.leaders(posts),
      benchmark: await this.benchmark(brand.categoryKey, actor.brandId, totals, since),
    };
  }

  async campaign(user: AuthUser, id: string) {
    const actor = requireBrand(user);
    const c = await this.prisma.campaign.findFirst({ where: { id, brandId: actor.brandId, deletedAt: null }, select: { id: true, title: true, status: true, createdAt: true, brand: { select: { categoryKey: true } }, criteria: { select: { categoryKey: true } } } });
    if (!c) throw AppError.notFound('Campaign');
    const since = new Date(0);
    const [per, timeline, posts] = await Promise.all([this.rawByCampaign([id], since), this.timeline([id], since), this.postStats([id], since)]);
    const raw = per.get(id) ?? this.empty();
    raw.posts = posts.length;
    raw.creators = new Set(posts.map((p) => p.creatorId)).size;
    const totals = totalsOf(raw);
    const categoryKey = c.criteria?.categoryKey ?? c.brand.categoryKey;
    return {
      campaign: { id: c.id, title: c.title, status: c.status, categoryKey },
      totals,
      timeline,
      ...this.leaders(posts),
      benchmark: await this.benchmark(categoryKey, actor.brandId, totals, new Date(Date.now() - 365 * 86_400_000)),
    };
  }

  async export(user: AuthUser, body: RoiExportBody): Promise<{ body: Buffer | string; contentType: string; filename: string }> {
    const columns = ['Campaign', 'Status', 'Spend (₹)', 'Reach', 'Impressions', 'Engagement', 'Posts', 'Creators', 'Cost / engagement (₹)', 'Cost / 1k reach (₹)'];
    const line = (title: string, status: string, t: RoiTotals) => [title, status, rupees(t.spendPaise), t.reach, t.impressions, t.engagement, t.posts, t.creators, t.cpePaise == null ? '' : rupees(t.cpePaise), t.cpmReachPaise == null ? '' : rupees(t.cpmReachPaise)];
    let rows: (string | number)[][];
    let title: string;
    let totals: RoiTotals;
    if (body.campaignId) {
      const r = await this.campaign(user, body.campaignId);
      rows = [line(r.campaign.title, r.campaign.status, r.totals), [], ['Creator', 'Posts', 'Reach', 'Engagement', 'Spend (₹)'], ...r.topCreators.map((c) => [c.name, c.posts, c.reach, c.engagement, rupees(c.spendPaise)])];
      title = `ROI · ${r.campaign.title}`;
      totals = r.totals;
    } else {
      const r = await this.brand(user, body.range);
      rows = [...r.campaigns.map((c) => line(c.title, c.status, c.totals)), line('TOTAL', '', r.totals)];
      title = `ROI · last ${body.range}`;
      totals = r.totals;
    }
    const filename = `velvet-roi-${body.campaignId ? 'campaign' : body.range}.${body.format}`;
    if (body.format === 'csv') {
      const esc = (v: unknown) => {
        const str = String(v ?? '');
        const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
        return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
      };
      return { body: '﻿' + [columns, ...rows].map((r) => r.map(esc).join(',')).join('\n') + '\n', contentType: 'text/csv; charset=utf-8', filename };
    }
    try {
      const pdfRows = rows.filter((r) => r.length === columns.length).map((r) => r.map(String));
      const pdf = await this.documents.renderTablePdf(title, `Spend ₹${rupees(totals.spendPaise)} · Reach ${totals.reach} · Engagement ${totals.engagement} · ER ${totals.engagementRate}%`, columns, pdfRows);
      return { body: pdf, contentType: 'application/pdf', filename };
    } catch {
      throw new AppError('PDF_UNAVAILABLE', 'PDF rendering is unavailable right now. Try CSV.', 503);
    }
  }

  async quick(brandId: string) {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [active, agg] = await Promise.all([
      this.prisma.campaign.count({ where: { brandId, deletedAt: null, status: 'live' } }),
      this.prisma.campaignMetricsDaily.aggregate({ where: { campaign: { brandId }, date: { gte: since } }, _sum: { spendPaise: true, reach: true } }),
    ]);
    return { activeCampaigns: active, spend30dPaise: Number(agg._sum.spendPaise ?? 0), reach30d: Number(agg._sum.reach ?? 0) };
  }

  private empty(): Raw {
    return { spend: 0, reach: 0, impressions: 0, engagement: 0, posts: 0, creators: 0 };
  }

  private sum(xs: Raw[]): Raw {
    return xs.reduce((a, b) => ({ spend: a.spend + b.spend, reach: a.reach + b.reach, impressions: a.impressions + b.impressions, engagement: a.engagement + b.engagement, posts: a.posts + b.posts, creators: a.creators + b.creators }), this.empty());
  }

  private async rawByCampaign(ids: string[], since: Date): Promise<Map<string, Raw>> {
    const out = new Map<string, Raw>();
    if (!ids.length) return out;
    const [daily, payouts] = await Promise.all([
      this.prisma.campaignMetricsDaily.groupBy({ by: ['campaignId'], where: { campaignId: { in: ids }, date: { gte: since } }, _sum: { spendPaise: true, reach: true, views: true, engagement: true, posts: true } }),
      this.prisma.payout.groupBy({ by: ['campaignId'], where: { campaignId: { in: ids }, createdAt: { gte: since }, status: { notIn: ['failed', 'reversed'] } }, _sum: { grossPaise: true } }),
    ]);
    const paid = new Map(payouts.map((p) => [p.campaignId!, Number(p._sum.grossPaise ?? 0)]));
    for (const d of daily) {
      const spend = Number(d._sum.spendPaise ?? 0);
      out.set(d.campaignId, { spend: spend > 0 ? spend : (paid.get(d.campaignId) ?? 0), reach: Number(d._sum.reach ?? 0), impressions: Number(d._sum.views ?? 0), engagement: Number(d._sum.engagement ?? 0), posts: d._sum.posts ?? 0, creators: 0 });
    }
    for (const [id, spend] of paid) if (!out.has(id)) out.set(id, { ...this.empty(), spend });
    return out;
  }

  private async timeline(ids: string[], since: Date) {
    if (!ids.length) return [];
    const rows = await this.prisma.campaignMetricsDaily.groupBy({ by: ['date'], where: { campaignId: { in: ids }, date: { gte: since } }, _sum: { spendPaise: true, reach: true, views: true, engagement: true }, orderBy: { date: 'asc' } });
    return rows.map((r) => ({ date: r.date.toISOString().slice(0, 10), spendPaise: Number(r._sum.spendPaise ?? 0), reach: Number(r._sum.reach ?? 0), impressions: Number(r._sum.views ?? 0), engagement: Number(r._sum.engagement ?? 0) }));
  }

  private async postStats(ids: string[], since: Date) {
    if (!ids.length) return [];
    const posts = await this.prisma.trackedPost.findMany({
      where: { campaignId: { in: ids }, createdAt: { gte: since } },
      select: {
        id: true,
        url: true,
        platform: true,
        creatorId: true,
        applicationId: true,
        creator: { select: { name: true, handle: true, avatarUrl: true } },
        snapshots: { orderBy: { capturedAt: 'desc' }, take: 1, select: { views: true, likes: true, comments: true, shares: true, saves: true, reach: true } },
      },
    });
    const appIds = posts.map((p) => p.applicationId).filter((x): x is string => !!x);
    const payouts = appIds.length ? await this.prisma.payout.findMany({ where: { applicationId: { in: appIds }, status: { notIn: ['failed', 'reversed'] } }, select: { applicationId: true, grossPaise: true } }) : [];
    const spendByApp = new Map(payouts.map((p) => [p.applicationId!, Number(p.grossPaise)]));
    const seenApp = new Set<string>();
    return posts.map((p) => {
      const s = p.snapshots[0];
      const engagement = s ? s.likes + s.comments + (s.shares ?? 0) + (s.saves ?? 0) : 0;
      const reach = s ? (s.reach ?? s.views) : 0;
      let spend = 0;
      if (p.applicationId && !seenApp.has(p.applicationId)) {
        seenApp.add(p.applicationId);
        spend = spendByApp.get(p.applicationId) ?? 0;
      }
      return { id: p.id, url: p.url, platform: p.platform, creatorId: p.creatorId, creator: p.creator, impressions: s?.views ?? 0, reach, engagement, spend };
    });
  }

  private leaders(posts: Awaited<ReturnType<RoiService['postStats']>>) {
    const by = new Map<string, { creatorId: string; name: string; handle: string; avatarUrl: string | null; posts: number; reach: number; engagement: number; spendPaise: number }>();
    for (const p of posts) {
      const cur = by.get(p.creatorId) ?? { creatorId: p.creatorId, name: p.creator.name, handle: p.creator.handle, avatarUrl: p.creator.avatarUrl, posts: 0, reach: 0, engagement: 0, spendPaise: 0 };
      cur.posts += 1;
      cur.reach += p.reach;
      cur.engagement += p.engagement;
      cur.spendPaise += p.spend;
      by.set(p.creatorId, cur);
    }
    const topCreators = [...by.values()].map((c) => ({ ...c, cpePaise: ratio(c.spendPaise, c.engagement) })).sort((a, b) => b.engagement - a.engagement).slice(0, 10);
    const topContent = [...posts]
      .sort((a, b) => b.engagement - a.engagement)
      .slice(0, 10)
      .map((p) => ({ trackedPostId: p.id, url: p.url, platform: p.platform, creatorName: p.creator.name, reach: p.reach, impressions: p.impressions, engagement: p.engagement, engagementRate: p.reach > 0 ? Math.round((p.engagement / p.reach) * 10000) / 100 : 0 }));
    return { topCreators, topContent };
  }

  private async benchmark(categoryKey: string, brandId: string, own: RoiTotals, since: Date) {
    const rows = await this.prisma.campaignMetricsDaily.groupBy({
      by: ['brandId'],
      where: { date: { gte: since }, brandId: { not: brandId }, campaign: { brand: { categoryKey, isTest: false, deletedAt: null } } },
      _sum: { spendPaise: true, reach: true, engagement: true },
    });
    const brands = rows.filter((r) => r.brandId && Number(r._sum.reach ?? 0) > 0);
    const available = brands.length >= MIN_BENCH_BRANDS;
    const er = available ? median(brands.map((r) => (Number(r._sum.engagement ?? 0) / Number(r._sum.reach)) * 100)) : null;
    const cpe = available ? median(brands.filter((r) => Number(r._sum.engagement ?? 0) > 0).map((r) => Number(r._sum.spendPaise ?? 0) / Number(r._sum.engagement))) : null;
    const cpm = available ? median(brands.map((r) => (Number(r._sum.spendPaise ?? 0) * 1000) / Number(r._sum.reach))) : null;
    const round2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);
    const benchEr = round2(er);
    const benchCpe = cpe == null ? null : Math.round(cpe);
    const benchCpm = cpm == null ? null : Math.round(cpm);
    return {
      categoryKey,
      sampleBrands: available ? brands.length : 0,
      available,
      engagementRate: benchEr,
      cpePaise: benchCpe,
      cpmReachPaise: benchCpm,
      delta: {
        engagementRate: benchEr == null ? null : round2(own.engagementRate - benchEr),
        cpePaise: benchCpe == null || own.cpePaise == null ? null : own.cpePaise - benchCpe,
        cpmReachPaise: benchCpm == null || own.cpmReachPaise == null ? null : own.cpmReachPaise - benchCpm,
      },
    };
  }
}
