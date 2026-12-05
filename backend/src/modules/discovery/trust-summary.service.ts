import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import { VISIBLE_REVIEW, weightedAverage } from '../marketplace/trust/reviews.service.js';

export interface TrustBreakdown {
  key: string;
  label: string;
  value: number | null;
  unit: 'stars' | 'pct' | 'bool';
  weight: number;
}

export interface TrustSummary {
  score: number | null;
  band: 'excellent' | 'good' | 'fair' | 'new';
  rating: { average: number | null; count: number };
  breakdown: TrustBreakdown[];
  completedCollabs: number;
}

const CREATOR_KEYS: [string, string][] = [
  ['quality', 'Content quality'],
  ['timeliness', 'On-time delivery'],
  ['professionalism', 'Professionalism'],
];
const BRAND_KEYS: [string, string][] = [
  ['paymentTimeliness', 'Paid on time'],
  ['briefClarity', 'Clear brief'],
  ['communication', 'Communication'],
];

function avgKey(rows: { scores: unknown }[], key: string): number | null {
  const vals = rows.map((r) => (r.scores as Record<string, number>)?.[key]).filter((v): v is number => typeof v === 'number');
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
}

function bandOf(score: number | null): TrustSummary['band'] {
  if (score == null) return 'new';
  return score >= 85 ? 'excellent' : score >= 70 ? 'good' : 'fair';
}

@Injectable()
export class TrustSummaryService {
  constructor(private readonly prisma: PrismaService) {}

  private compose(rows: { scores: unknown; overall: number; weight: number }[], keys: [string, string][], rate: { key: string; label: string; value: number | null }, verified: boolean, completed: number): TrustSummary {
    const rating = weightedAverage(rows);
    const breakdown: TrustBreakdown[] = keys.map(([key, label]) => ({ key, label, value: avgKey(rows, key), unit: 'stars', weight: 20 }));
    breakdown.push({ key: rate.key, label: rate.label, value: rate.value, unit: 'pct', weight: 25 });
    breakdown.push({ key: 'verified', label: 'Verified', value: verified ? 1 : 0, unit: 'bool', weight: 15 });
    if (!rows.length) return { score: null, band: 'new', rating, breakdown, completedCollabs: completed };
    const ratingPart = ((rating.average ?? 0) / 5) * 60;
    const ratePart = ((rate.value ?? 80) / 100) * 25;
    const score = Math.round(Math.min(100, ratingPart + ratePart + (verified ? 15 : 0)));
    return { score, band: bandOf(score), rating, breakdown, completedCollabs: completed };
  }

  async creator(idOrHandle: string): Promise<TrustSummary> {
    const isUuid = /^[0-9a-f-]{36}$/i.test(idOrHandle);
    const c = await this.prisma.creator.findFirst({
      where: { ...(isUuid ? { id: idOrHandle } : { handle: { equals: idOrHandle.replace(/^@+/, ''), mode: 'insensitive' } }), deletedAt: null, status: 'active' },
      select: { id: true, flags: true, trustBand: true, kycStatus: true },
    });
    if (!c) throw AppError.notFound('Creator');
    const [rows, apps] = await Promise.all([
      this.prisma.review.findMany({ where: { ...VISIBLE_REVIEW, direction: 'brand_to_creator', creatorId: c.id }, select: { scores: true, overall: true, weight: true } }),
      this.prisma.application.groupBy({ by: ['status'], where: { creatorId: c.id, status: { in: ['shortlisted', 'content_submitted', 'live', 'completed'] } }, _count: { _all: true } }),
    ]);
    const completed = apps.filter((a) => a.status === 'completed').reduce((n, a) => n + a._count._all, 0);
    const approved = apps.filter((a) => a.status !== 'completed').reduce((n, a) => n + a._count._all, 0);
    const rate = completed + approved ? Math.round((completed / (completed + approved)) * 100) : null;
    const verified = c.flags.includes('verified') || c.trustBand === 'excellent' || c.kycStatus === 'verified';
    return this.compose(rows, CREATOR_KEYS, { key: 'completionRate', label: 'Completion rate', value: rate }, verified, completed);
  }

  async brands(brandIds: string[]): Promise<TrustSummary> {
    const [rows, brands, payouts, completed] = await Promise.all([
      this.prisma.review.findMany({ where: { ...VISIBLE_REVIEW, direction: 'creator_to_brand', brandId: { in: brandIds } }, select: { scores: true, overall: true, weight: true } }),
      this.prisma.brand.findMany({ where: { id: { in: brandIds } }, select: { verified: true } }),
      this.prisma.payout.findMany({ where: { status: 'paid', campaign: { brandId: { in: brandIds } } }, select: { paidAt: true, expectedAt: true }, take: 2000 }),
      this.prisma.application.count({ where: { status: 'completed', campaign: { brandId: { in: brandIds } } } }),
    ]);
    const onTime = payouts.filter((p) => !p.expectedAt || !p.paidAt || p.paidAt.getTime() <= p.expectedAt.getTime() + 86_400_000).length;
    const rate = payouts.length ? Math.round((onTime / payouts.length) * 100) : null;
    return this.compose(rows, BRAND_KEYS, { key: 'paidOnTimeRate', label: 'Payouts on time', value: rate }, brands.some((b) => b.verified), completed);
  }

  async brand(brandId: string): Promise<TrustSummary> {
    const b = await this.prisma.brand.findFirst({ where: { id: brandId, deletedAt: null }, select: { id: true } });
    if (!b) throw AppError.notFound('Brand');
    return this.brands([b.id]);
  }

  async pageBrandIds(slug: string): Promise<string[]> {
    const page = await this.prisma.brandPage.findFirst({ where: { slug: slug.toLowerCase(), deletedAt: null }, select: { accounts: { where: { role: 'owner' }, select: { brandId: true } } } });
    if (!page) throw AppError.notFound('Page');
    return page.accounts.map((a) => a.brandId);
  }

  async page(slug: string): Promise<TrustSummary> {
    return this.brands(await this.pageBrandIds(slug));
  }
}
