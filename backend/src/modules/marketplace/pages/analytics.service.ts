import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { requireBrand, requireCreator } from '../access.js';
import { AppError } from '../../../common/errors.js';
import { istToday } from '../marketplace.util.js';

const DAY_MS_RANGE = 86_400_000;

export const analyticsQuerySchema = z.object({ range: z.enum(['7d', '30d', '90d', 'all']).default('30d') });
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

const RANGE_DAYS: Record<AnalyticsQuery['range'], number> = { '7d': 7, '30d': 30, '90d': 90, all: 365 };

function rangeStart(range: AnalyticsQuery['range']): Date {
  return new Date(istToday().getTime() - (RANGE_DAYS[range] - 1) * DAY_MS_RANGE);
}

function days(from: Date): string[] {
  const out: string[] = [];
  for (let t = from.getTime(); t <= istToday().getTime(); t += DAY_MS_RANGE) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const key = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async creator(user: AuthUser, query: AnalyticsQuery) {
    const creatorId = requireCreator(user);
    const from = rangeStart(query.range);
    const metrics = await this.prisma.$queryRaw<{ d: Date; views: bigint; reach: bigint; engagement: bigint }[]>`
      WITH per_post AS (
        SELECT s.tracked_post_id, (s.captured_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
          max(s.views) AS views, max(coalesce(s.reach, 0)) AS reach,
          max(s.likes + s.comments + coalesce(s.shares, 0) + coalesce(s.saves, 0)) AS engagement
        FROM post_metric_snapshots s JOIN tracked_posts t ON t.id = s.tracked_post_id
        WHERE t.creator_id = ${creatorId}::uuid AND s.captured_at >= ${from}
        GROUP BY 1, 2
      )
      SELECT d, sum(views)::bigint AS views, sum(reach)::bigint AS reach, sum(engagement)::bigint AS engagement FROM per_post GROUP BY d ORDER BY d`;
    const payouts = await this.prisma.payout.findMany({
      where: { creatorId, status: 'paid', paidAt: { gte: from } },
      select: { paidAt: true, netPaise: true },
    });
    const earnings = new Map<string, number>();
    for (const p of payouts) if (p.paidAt) earnings.set(key(p.paidAt), (earnings.get(key(p.paidAt)) ?? 0) + n(p.netPaise));
    const byDay = new Map(metrics.map((m) => [key(m.d), m]));
    const series = days(from).map((date) => {
      const m = byDay.get(date);
      return { date, views: n(m?.views), reach: n(m?.reach), engagement: n(m?.engagement), earningsPaise: earnings.get(date) ?? 0 };
    });
    const peak = (f: 'views' | 'reach' | 'engagement') => series.reduce((a, s) => Math.max(a, s[f]), 0);
    const views = peak('views');
    const engagement = peak('engagement');
    return {
      range: query.range,
      totals: {
        views,
        reach: peak('reach'),
        engagement,
        engagementRate: views ? Math.round((engagement / views) * 10000) / 100 : 0,
        earningsPaise: series.reduce((a, s) => a + s.earningsPaise, 0),
      },
      series,
    };
  }

  async page(user: AuthUser, pageId: string, query: AnalyticsQuery) {
    const actor = requireBrand(user);
    const link = await this.prisma.brandPageAccount.findUnique({ where: { pageId_brandId: { pageId, brandId: actor.brandId } }, select: { page: { select: { deletedAt: true, followersCount: true } } } });
    if (!link || link.page.deletedAt) throw AppError.notFound('Page');
    const from = rangeStart(query.range);
    const [baseline, follows, views, campaigns] = await Promise.all([
      this.prisma.pageFollow.count({ where: { pageId, createdAt: { lt: from } } }),
      this.prisma.pageFollow.findMany({ where: { pageId, createdAt: { gte: from } }, select: { createdAt: true } }),
      this.prisma.brandPageViewDaily.findMany({ where: { pageId, date: { gte: from } }, select: { date: true, views: true } }),
      this.prisma.campaign.findMany({
        where: { pageId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, status: true, applicantsCount: true, slots: true, slotsFilled: true, brandId: true, publishedAt: true },
      }),
    ]);
    const metrics = campaigns.length
      ? await this.prisma.campaignMetricsDaily.groupBy({
          by: ['campaignId'],
          where: { campaignId: { in: campaigns.map((c) => c.id) }, date: { gte: from } },
          _sum: { views: true, reach: true, engagement: true, posts: true },
        })
      : [];
    const gained = new Map<string, number>();
    for (const f of follows) gained.set(key(f.createdAt), (gained.get(key(f.createdAt)) ?? 0) + 1);
    const viewMap = new Map(views.map((v) => [key(v.date), v.views]));
    let running = baseline;
    const followerSeries = days(from).map((date) => {
      const g = gained.get(date) ?? 0;
      running += g;
      return { date, followers: running, gained: g };
    });
    const viewSeries = days(from).map((date) => ({ date, views: viewMap.get(date) ?? 0 }));
    const metricMap = new Map(metrics.map((m) => [m.campaignId, m._sum]));
    return {
      range: query.range,
      followers: { total: link.page.followersCount, series: followerSeries },
      views: { total: viewSeries.reduce((a, v) => a + v.views, 0), series: viewSeries },
      campaigns: campaigns.map((c) => {
        const m = metricMap.get(c.id);
        const v = n(m?.views);
        const e = n(m?.engagement);
        return {
          id: c.id,
          title: c.title,
          status: c.status,
          brandId: c.brandId,
          publishedAt: c.publishedAt?.toISOString() ?? null,
          applicantsCount: c.applicantsCount,
          slots: c.slots,
          slotsFilled: c.slotsFilled,
          posts: n(m?.posts),
          views: v,
          reach: n(m?.reach),
          engagement: e,
          engagementRate: v ? Math.round((e / v) * 10000) / 100 : 0,
        };
      }),
    };
  }

  async recordView(pageId: string): Promise<void> {
    const date = istToday();
    await this.prisma.brandPageViewDaily.upsert({
      where: { pageId_date: { pageId, date } },
      create: { pageId, date, views: 1 },
      update: { views: { increment: 1 } },
    });
  }
}
