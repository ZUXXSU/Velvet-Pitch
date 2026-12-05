import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import { dateInTz, dateOnly, startOfDayInTz } from '../lib/http.js';

export type ReportRange = '7d' | '30d' | '90d' | 'all';

export interface BrandDashboardDto {
  kpis: {
    liveCampaigns: number;
    totalApplicants: number;
    activeCreators: number;
    totalReach: number;
    totalEngagement: number;
    spendMtdPaise: number;
  };
  weeklyReach: Array<{ day: string; value: number }>;
}

export interface CampaignReportDto {
  campaignId: string;
  title: string;
  reach: number;
  engagement: number;
  ctr: number;
  posts: number;
  cpePaise: number;
}

export interface CreatorDashboardDto {
  lifetimeCampaigns: number;
  totalRevenuePaise: number;
  timeSavedHours: number;
  trustScore: number | null;
  monthlyEarnings: Array<{ month: string; valuePaise: number }>;
  activity: Array<{ text: string; at: string }>;
}

export interface AdminOverviewDto {
  creators: { total: number; kycVerified: number; premium: number; newLast30d: number };
  brands: { total: number; verified: number; newLast30d: number };
  campaigns: { live: number; pendingReview: number; completedLast30d: number };
  applications: { last30d: number; live: number; awaitingDecision: number };
  socials: { instagramConnected: number; youtubeConnected: number; reauthRequired: number };
  content: { trackedPosts: number; totalViews: number; totalReach: number; totalEngagement: number };
  money: { collectedMtdPaise: number; payoutsPaidMtdPaise: number; payoutsPendingPaise: number };
  trust: { average: number | null; bands: Record<string, number> };
  generatedAt: string;
}

const IST = 'Asia/Kolkata';
const DAY = 86_400_000;
const HOURS_SAVED_PER_CAMPAIGN = 6;
const ACTIVE_APPLICATION_STATUSES = ['shortlisted', 'content_submitted', 'live'] as const;

function rangeStart(range: ReportRange, now = new Date()): Date | null {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : null;
  return days === null ? null : new Date(now.getTime() - days * DAY);
}

function monthStartIst(now = new Date()): Date {
  const ymd = dateInTz(now, IST);
  const first = `${ymd.slice(0, 8)}01`;
  return startOfDayInTz(new Date(`${first}T12:00:00+05:30`), IST);
}

const num = (v: bigint | number | null | undefined): number => (v === null || v === undefined ? 0 : Number(v));

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  parseRange(raw: string | undefined): ReportRange {
    const r = raw ?? '30d';
    if (r === '7d' || r === '30d' || r === '90d' || r === 'all') return r;
    throw new AppError('VALIDATION_FAILED', "range must be one of '7d', '30d', '90d', 'all'", 400);
  }

  async brandDashboard(brandId: string, range: ReportRange): Promise<BrandDashboardDto> {
    const since = rangeStart(range);
    const [liveCampaigns, totalApplicants, activeCreatorRows] = await Promise.all([
      this.prisma.campaign.count({ where: { brandId, status: 'live', deletedAt: null } }),
      this.prisma.application.count({
        where: { campaign: { brandId }, ...(since ? { appliedAt: { gte: since } } : {}) },
      }),
      this.prisma.application.findMany({
        where: { campaign: { brandId }, status: { in: [...ACTIVE_APPLICATION_STATUSES] } },
        distinct: ['creatorId'],
        select: { creatorId: true },
      }),
    ]);
    const sinceDate = since ? dateOnly(dateInTz(since, IST)) : new Date(0);
    const totals = await this.prisma.$queryRaw<Array<{ reach: bigint | null; engagement: bigint | null }>>`
      SELECT sum(CASE WHEN x.reach > 0 THEN x.reach ELSE x.views END)::bigint AS reach,
             sum(x.engagement)::bigint AS engagement
      FROM (
        SELECT DISTINCT ON (d.campaign_id) d.reach, d.views, d.engagement
        FROM campaign_metrics_daily d
        JOIN campaigns c ON c.id = d.campaign_id
        WHERE c.brand_id = ${brandId}::uuid AND d.date >= ${sinceDate}::date
        ORDER BY d.campaign_id, d.date DESC
      ) x`;
    const paid = await this.prisma.paymentOrder.aggregate({
      where: { brandId, status: 'paid', paidAt: { gte: monthStartIst() } },
      _sum: { amountPaise: true },
    });
    return {
      kpis: {
        liveCampaigns,
        totalApplicants,
        activeCreators: activeCreatorRows.length,
        totalReach: num(totals[0]?.reach),
        totalEngagement: num(totals[0]?.engagement),
        spendMtdPaise: num(paid._sum.amountPaise),
      },
      weeklyReach: await this.dailyReach(brandId, 7),
    };
  }

  private async dailyReach(brandId: string, days: number): Promise<Array<{ day: string; value: number }>> {
    const today = dateOnly(dateInTz(new Date(), IST));
    const start = new Date(today.getTime() - days * DAY);
    const rows = await this.prisma.$queryRaw<Array<{ day: string; total: bigint | null }>>`
      SELECT to_char(g.day, 'YYYY-MM-DD') AS day,
             (SELECT sum(CASE WHEN l.reach > 0 THEN l.reach ELSE l.views END)
              FROM (
                SELECT DISTINCT ON (d.campaign_id) d.reach, d.views
                FROM campaign_metrics_daily d
                JOIN campaigns c ON c.id = d.campaign_id
                WHERE c.brand_id = ${brandId}::uuid AND d.date <= g.day
                ORDER BY d.campaign_id, d.date DESC
              ) l)::bigint AS total
      FROM generate_series(${start}::date, ${today}::date, interval '1 day') AS g(day)
      ORDER BY g.day`;
    const out: Array<{ day: string; value: number }> = [];
    for (let i = 1; i < rows.length; i++) {
      const prev = num(rows[i - 1]?.total);
      const cur = num(rows[i]?.total);
      out.push({ day: rows[i]?.day ?? '', value: Math.max(0, cur - prev) });
    }
    return out;
  }

  async brandCampaignsPage(
    brandId: string,
    range: ReportRange,
    query: { page?: unknown; pageSize?: unknown; sort?: unknown },
  ): Promise<{ data: CampaignReportDto[]; meta: { page: number; pageSize: number; total: number } }> {
    const { page, pageSize, skip, take, sort } = parsePage(query);
    const rows = await this.brandCampaigns(brandId, range);
    const field = sort && ['title', 'reach', 'engagement', 'ctr', 'posts', 'cpePaise'].includes(sort.field) ? (sort.field as keyof CampaignReportDto) : null;
    if (field) {
      const dir = sort?.direction === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        const x = a[field];
        const y = b[field];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y)) * dir;
      });
    }
    return toPage(rows.slice(skip, skip + take), rows.length, page, pageSize);
  }

  async brandCampaigns(brandId: string, range: ReportRange = 'all'): Promise<CampaignReportDto[]> {
    const since = rangeStart(range);
    const campaigns = await this.prisma.campaign.findMany({
      where: {
        brandId,
        deletedAt: null,
        status: { in: ['live', 'paused', 'completed'] },
        ...(since ? { OR: [{ status: 'live' as const }, { updatedAt: { gte: since } }] } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, budgetPaise: true },
    });
    if (!campaigns.length) return [];
    const ids = campaigns.map((c) => c.id);
    const metrics = await this.prisma.$queryRaw<
      Array<{ campaign_id: string; reach: bigint; views: bigint; engagement: bigint; posts: number; spend_paise: bigint }>
    >`
      SELECT DISTINCT ON (campaign_id) campaign_id, reach, views, engagement, posts, spend_paise
      FROM campaign_metrics_daily WHERE campaign_id = ANY(${ids}::uuid[])
      ORDER BY campaign_id, date DESC`;
    const byId = new Map(metrics.map((m) => [m.campaign_id, m]));
    const payouts = await this.prisma.payout.groupBy({
      by: ['campaignId'],
      where: { campaignId: { in: ids }, status: { notIn: ['failed', 'reversed'] } },
      _sum: { grossPaise: true },
    });
    const spendById = new Map(payouts.map((p) => [p.campaignId, num(p._sum.grossPaise)]));
    return campaigns.map((c) => {
      const m = byId.get(c.id);
      const reach = m ? (num(m.reach) > 0 ? num(m.reach) : num(m.views)) : 0;
      const engagement = m ? num(m.engagement) : 0;
      const spend = spendById.get(c.id) || num(m?.spend_paise) || num(c.budgetPaise);
      return {
        campaignId: c.id,
        title: c.title,
        reach,
        engagement,
        ctr: 0,
        posts: m ? Number(m.posts) : 0,
        cpePaise: engagement > 0 ? Math.round(spend / engagement) : 0,
      };
    });
  }

  async adminOverview(): Promise<AdminOverviewDto> {
    const now = new Date();
    const d30 = new Date(now.getTime() - 30 * DAY);
    const mtd = monthStartIst(now);
    const [
      creatorsTotal,
      kycVerified,
      premium,
      newCreators,
      brandsTotal,
      brandsVerified,
      newBrands,
      liveCampaigns,
      pendingReview,
      completed30,
      apps30,
      appsLive,
      appsAwaiting,
      igConnected,
      ytConnected,
      reauth,
      tracked,
      collected,
      paidOut,
      pending,
      trustAvg,
      bands,
    ] = await Promise.all([
      this.prisma.creator.count({ where: { deletedAt: null } }),
      this.prisma.creator.count({ where: { deletedAt: null, kycStatus: 'verified' } }),
      this.prisma.creator.count({ where: { deletedAt: null, premium: true } }),
      this.prisma.creator.count({ where: { deletedAt: null, createdAt: { gte: d30 } } }),
      this.prisma.brand.count(),
      this.prisma.brand.count({ where: { verified: true } }),
      this.prisma.brand.count({ where: { createdAt: { gte: d30 } } }),
      this.prisma.campaign.count({ where: { status: 'live', deletedAt: null } }),
      this.prisma.campaign.count({ where: { status: 'pending_review', deletedAt: null } }),
      this.prisma.campaign.count({ where: { status: 'completed', closedAt: { gte: d30 } } }),
      this.prisma.application.count({ where: { appliedAt: { gte: d30 } } }),
      this.prisma.application.count({ where: { status: 'live' } }),
      this.prisma.application.count({ where: { status: { in: ['applied', 'under_review'] } } }),
      this.prisma.socialAccount.count({ where: { platform: 'instagram', connected: true, status: 'active' } }),
      this.prisma.socialAccount.count({ where: { platform: 'youtube', connected: true, status: 'active' } }),
      this.prisma.socialAccount.count({ where: { status: 'reauth_required' } }),
      this.prisma.trackedPost.count({ where: { status: { in: ['tracking', 'completed'] } } }),
      this.prisma.paymentOrder.aggregate({ where: { status: 'paid', paidAt: { gte: mtd } }, _sum: { amountPaise: true } }),
      this.prisma.payout.aggregate({ where: { status: 'paid', paidAt: { gte: mtd } }, _sum: { netPaise: true } }),
      this.prisma.payout.aggregate({ where: { status: { in: ['queued', 'processing', 'on_hold'] } }, _sum: { netPaise: true } }),
      this.prisma.creator.aggregate({ where: { deletedAt: null, trustScore: { not: null } }, _avg: { trustScore: true } }),
      this.prisma.creator.groupBy({ by: ['trustBand'], where: { deletedAt: null }, _count: { _all: true } }),
    ]);
    const content = await this.prisma.$queryRaw<Array<{ views: bigint | null; reach: bigint | null; engagement: bigint | null }>>`
      SELECT sum(x.views)::bigint AS views, sum(x.reach)::bigint AS reach, sum(x.engagement)::bigint AS engagement
      FROM (
        SELECT DISTINCT ON (campaign_id) views, reach, engagement
        FROM campaign_metrics_daily ORDER BY campaign_id, date DESC
      ) x`;
    return {
      creators: { total: creatorsTotal, kycVerified, premium, newLast30d: newCreators },
      brands: { total: brandsTotal, verified: brandsVerified, newLast30d: newBrands },
      campaigns: { live: liveCampaigns, pendingReview, completedLast30d: completed30 },
      applications: { last30d: apps30, live: appsLive, awaitingDecision: appsAwaiting },
      socials: { instagramConnected: igConnected, youtubeConnected: ytConnected, reauthRequired: reauth },
      content: {
        trackedPosts: tracked,
        totalViews: num(content[0]?.views),
        totalReach: num(content[0]?.reach),
        totalEngagement: num(content[0]?.engagement),
      },
      money: {
        collectedMtdPaise: num(collected._sum.amountPaise),
        payoutsPaidMtdPaise: num(paidOut._sum.netPaise),
        payoutsPendingPaise: num(pending._sum.netPaise),
      },
      trust: {
        average: trustAvg._avg.trustScore !== null ? Math.round(trustAvg._avg.trustScore * 10) / 10 : null,
        bands: Object.fromEntries(bands.map((b) => [b.trustBand, b._count._all])),
      },
      generatedAt: now.toISOString(),
    };
  }

  async creatorEarningsMonthly(creatorId: string, months = 12): Promise<Array<{ month: string; valuePaise: number }>> {
    const now = new Date();
    const keys: string[] = [];
    const [y, m] = dateInTz(now, IST).split('-').map(Number) as [number, number];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1 - i, 1));
      keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    const from = startOfDayInTz(new Date(`${keys[0]}-01T12:00:00+05:30`), IST);
    const rows = await this.prisma.$queryRaw<Array<{ month: string; total: bigint }>>`
      SELECT to_char(paid_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, sum(net_paise)::bigint AS total
      FROM payouts
      WHERE creator_id = ${creatorId}::uuid AND status = 'paid' AND paid_at >= ${from}
      GROUP BY 1`;
    const byMonth = new Map(rows.map((r) => [r.month, num(r.total)]));
    return keys.map((k) => ({ month: k, valuePaise: byMonth.get(k) ?? 0 }));
  }

  async creatorDashboard(creatorId: string): Promise<CreatorDashboardDto> {
    const [creator, completed, revenue, monthlyEarnings, events] = await Promise.all([
      this.prisma.creator.findUnique({ where: { id: creatorId }, select: { trustScore: true } }),
      this.prisma.application.count({ where: { creatorId, status: 'completed' } }),
      this.prisma.payout.aggregate({ where: { creatorId, status: 'paid' }, _sum: { netPaise: true } }),
      this.creatorEarningsMonthly(creatorId, 12),
      this.prisma.applicationEvent.findMany({
        where: { application: { creatorId } },
        orderBy: { at: 'desc' },
        take: 10,
        select: { event: true, at: true, application: { select: { campaign: { select: { title: true } } } } },
      }),
    ]);
    if (!creator) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    return {
      lifetimeCampaigns: completed,
      totalRevenuePaise: num(revenue._sum.netPaise),
      timeSavedHours: completed * HOURS_SAVED_PER_CAMPAIGN,
      trustScore: creator.trustScore,
      monthlyEarnings,
      activity: events.map((e) => ({ text: `${e.event} · ${e.application.campaign.title}`, at: e.at.toISOString() })),
    };
  }
}
