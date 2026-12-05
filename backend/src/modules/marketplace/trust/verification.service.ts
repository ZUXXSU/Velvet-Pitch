import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AppError } from '../../../common/errors.js';
import { parsePage, toPage } from '../../../common/pagination.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { requireBrand, requireCreator } from '../access.js';
import { ReportsService } from './reports.service.js';
import { ReviewsService } from './reviews.service.js';
import { BRAND_TIERS, CREATOR_TIERS, DEFAULT_THRESHOLDS, thresholdsSchema, type CandidatesQuery, type Thresholds, type TierRule } from './trust.schemas.js';

export type SubjectType = 'brand' | 'creator';
export const VERIFICATION_QUEUE = 'trust' as const;
export const VERIFICATION_JOB = 'verification-evaluate';
const SETTING_KEY = 'verification.thresholds';
const DAY = 86_400_000;

export interface SubjectMetrics {
  kycOrGstVerified: boolean;
  kycVerified: boolean;
  completedCampaigns: number;
  avgRating: number | null;
  ratings: number;
  upheldReports90d: number;
  disputeRatePct: number;
  accountAgeDays: number;
}

export interface Criterion {
  key: string;
  label: string;
  required: number | boolean;
  actual: number | boolean | null;
  met: boolean;
}

const LABELS: Record<keyof TierRule, string> = {
  kycOrGstVerified: 'KYC or GST verified',
  kycVerified: 'KYC verified',
  completedCampaigns: 'Completed campaigns',
  minAvgRating: 'Average rating',
  minRatings: 'Number of ratings',
  maxUpheldReports90d: 'Upheld reports in the last 90 days',
  maxDisputeRatePct: 'Payout dispute rate (%)',
  minAccountAgeDays: 'Account age (days)',
};

export function evaluateRule(rule: TierRule, m: SubjectMetrics): Criterion[] {
  const out: Criterion[] = [];
  const push = (key: keyof TierRule, required: number | boolean, actual: number | boolean | null, met: boolean) => out.push({ key, label: LABELS[key], required, actual, met });
  if (rule.kycOrGstVerified) push('kycOrGstVerified', true, m.kycOrGstVerified, m.kycOrGstVerified);
  if (rule.kycVerified) push('kycVerified', true, m.kycVerified, m.kycVerified);
  if (rule.completedCampaigns !== undefined) push('completedCampaigns', rule.completedCampaigns, m.completedCampaigns, m.completedCampaigns >= rule.completedCampaigns);
  if (rule.minAvgRating !== undefined) push('minAvgRating', rule.minAvgRating, m.avgRating, (m.avgRating ?? 0) >= rule.minAvgRating);
  if (rule.minRatings !== undefined) push('minRatings', rule.minRatings, m.ratings, m.ratings >= rule.minRatings);
  if (rule.maxUpheldReports90d !== undefined) push('maxUpheldReports90d', rule.maxUpheldReports90d, m.upheldReports90d, m.upheldReports90d <= rule.maxUpheldReports90d);
  if (rule.maxDisputeRatePct !== undefined) push('maxDisputeRatePct', rule.maxDisputeRatePct, m.disputeRatePct, m.disputeRatePct < rule.maxDisputeRatePct || (rule.maxDisputeRatePct === 0 && m.disputeRatePct === 0));
  if (rule.minAccountAgeDays !== undefined) push('minAccountAgeDays', rule.minAccountAgeDays, m.accountAgeDays, m.accountAgeDays >= rule.minAccountAgeDays);
  return out;
}

export function tiersProgress(type: SubjectType, thresholds: Thresholds, m: SubjectMetrics) {
  const order = type === 'brand' ? BRAND_TIERS : CREATOR_TIERS;
  const rules = thresholds[type] as Record<string, TierRule>;
  return order.map((tier) => {
    const criteria = evaluateRule(rules[tier] ?? {}, m);
    return { tier, eligible: criteria.every((c) => c.met), criteria };
  });
}

export function highestEligible(tiers: { tier: string; eligible: boolean }[]): string | null {
  let best: string | null = null;
  for (const t of tiers) {
    if (!t.eligible) break;
    best = t.tier;
  }
  return best;
}

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly reviews: ReviewsService,
    private readonly reports: ReportsService,
    private readonly queue: QueueService,
  ) {}

  async thresholds(): Promise<Thresholds> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: SETTING_KEY }, select: { value: true } });
    const parsed = thresholdsSchema.safeParse(row?.value);
    return parsed.success ? parsed.data : DEFAULT_THRESHOLDS;
  }

  async putThresholds(admin: AuthUser, body: Thresholds) {
    await this.prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      create: { key: SETTING_KEY, value: body as unknown as Prisma.InputJsonValue, updatedById: admin.userId },
      update: { value: body as unknown as Prisma.InputJsonValue, updatedById: admin.userId },
    });
    await this.audit.record({ actorId: admin.userId, action: 'verification.thresholds_update', entityType: 'system_setting', entityId: SETTING_KEY, data: body as unknown as Record<string, unknown> });
    return body;
  }

  async metrics(type: SubjectType, id: string): Promise<{ name: string; tier: string | null; ownerUserIds: string[]; metrics: SubjectMetrics }> {
    const since90 = new Date(Date.now() - 90 * DAY);
    if (type === 'brand') {
      const b = await this.prisma.brand.findFirst({
        where: { id, deletedAt: null },
        select: { name: true, verified: true, gstin: true, tier: true, createdAt: true, members: { where: { role: 'owner', removedAt: null }, select: { userId: true } } },
      });
      if (!b) throw AppError.notFound('Brand');
      const [completed, rating, upheld, disputes, invoices] = await Promise.all([
        this.prisma.campaign.count({ where: { brandId: id, status: 'completed' } }),
        this.reviews.aggregateForBrands([id]),
        this.reports.upheldCount('brand', id, since90),
        this.prisma.discrepancy.count({ where: { brandId: id, status: { in: ['open', 'resolved'] } } }),
        this.prisma.invoice.count({ where: { brandId: id } }),
      ]);
      return {
        name: b.name,
        tier: b.tier ?? null,
        ownerUserIds: b.members.map((m) => m.userId),
        metrics: {
          kycOrGstVerified: b.verified,
          kycVerified: b.verified,
          completedCampaigns: completed,
          avgRating: rating.average,
          ratings: rating.count,
          upheldReports90d: upheld,
          disputeRatePct: invoices ? Math.round((disputes / invoices) * 10000) / 100 : 0,
          accountAgeDays: Math.floor((Date.now() - b.createdAt.getTime()) / DAY),
        },
      };
    }
    const c = await this.prisma.creator.findUnique({ where: { id }, select: { name: true, kycStatus: true, badgeTier: true, createdAt: true, userId: true } });
    if (!c) throw AppError.notFound('Creator');
    const [completed, rating, upheld] = await Promise.all([
      this.prisma.application.count({ where: { creatorId: id, status: 'completed' } }),
      this.reviews.aggregateForCreator(id),
      this.reports.upheldCount('creator', id, since90),
    ]);
    return {
      name: c.name,
      tier: c.badgeTier ?? null,
      ownerUserIds: [c.userId],
      metrics: {
        kycOrGstVerified: c.kycStatus === 'verified',
        kycVerified: c.kycStatus === 'verified',
        completedCampaigns: completed,
        avgRating: rating.average,
        ratings: rating.count,
        upheldReports90d: upheld,
        disputeRatePct: 0,
        accountAgeDays: Math.floor((Date.now() - c.createdAt.getTime()) / DAY),
      },
    };
  }

  private async setTier(type: SubjectType, id: string, tier: string | null) {
    if (type === 'brand') await this.prisma.brand.update({ where: { id }, data: { tier } });
    else await this.prisma.creator.update({ where: { id }, data: { badgeTier: tier } });
  }

  async evaluate(type: SubjectType, id: string) {
    const thresholds = await this.thresholds();
    const subject = await this.metrics(type, id);
    const tiers = tiersProgress(type, thresholds, subject.metrics);
    const order: readonly string[] = type === 'brand' ? BRAND_TIERS : CREATOR_TIERS;
    const best = highestEligible(tiers);
    let current = subject.tier;
    if (current && (best === null || order.indexOf(best) < order.indexOf(current))) {
      await this.setTier(type, id, best);
      await this.audit.record({ action: 'verification.revoke', entityType: type, entityId: id, data: { from: current, to: best } });
      for (const uid of subject.ownerUserIds) {
        await this.notifications.notify(uid, { type: 'system', title: 'Badge updated', body: best ? `Your badge changed from ${current} to ${best} because some criteria are no longer met.` : `Your ${current} badge was removed because some criteria are no longer met.`, deepLink: '/verification' });
      }
      current = best;
    }
    if (best && order.indexOf(best) > (current ? order.indexOf(current) : -1)) {
      const existing = await this.prisma.verificationCandidate.findFirst({ where: { subjectType: type, subjectId: id, tier: best, status: 'pending' }, select: { id: true } });
      if (!existing) {
        await this.prisma.verificationCandidate.create({
          data: { id: randomUUID(), subjectType: type, subjectId: id, tier: best, snapshot: tiers.find((t) => t.tier === best) as unknown as Prisma.InputJsonValue },
        });
      }
    }
    const pending = await this.prisma.verificationCandidate.findFirst({ where: { subjectType: type, subjectId: id, status: 'pending' }, orderBy: { createdAt: 'desc' }, select: { id: true, tier: true, createdAt: true } });
    const nextIdx = current ? order.indexOf(current) + 1 : 0;
    return {
      subjectType: type,
      subjectId: id,
      currentTier: current,
      nextTier: order[nextIdx] ?? null,
      pendingCandidate: pending ? { id: pending.id, tier: pending.tier, createdAt: pending.createdAt.toISOString() } : null,
      tiers,
    };
  }

  progressFor(user: AuthUser, type: SubjectType) {
    return type === 'brand' ? this.evaluate('brand', requireBrand(user).brandId) : this.evaluate('creator', requireCreator(user));
  }

  async runAll(): Promise<{ brands: number; creators: number; revealed: number }> {
    const revealed = await this.reviews.revealDue();
    const brands = await this.prisma.brand.findMany({ where: { deletedAt: null, terminatedAt: null, status: 'active' }, select: { id: true } });
    for (const b of brands) await this.evaluate('brand', b.id);
    const creators = await this.prisma.creator.findMany({ where: { terminatedAt: null, status: 'active' }, select: { id: true } });
    for (const c of creators) await this.evaluate('creator', c.id);
    return { brands: brands.length, creators: creators.length, revealed };
  }

  async enqueueRun(): Promise<{ jobId: string }> {
    return { jobId: await this.queue.enqueue(VERIFICATION_QUEUE, VERIFICATION_JOB, {}) };
  }

  private async candidateDto(rows: Prisma.VerificationCandidateGetPayload<object>[]) {
    const brands = new Map((await this.prisma.brand.findMany({ where: { id: { in: rows.filter((r) => r.subjectType === 'brand').map((r) => r.subjectId) } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
    const creators = new Map((await this.prisma.creator.findMany({ where: { id: { in: rows.filter((r) => r.subjectType === 'creator').map((r) => r.subjectId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
    return rows.map((r) => ({
      id: r.id,
      subjectType: r.subjectType,
      subjectId: r.subjectId,
      subjectName: (r.subjectType === 'brand' ? brands.get(r.subjectId) : creators.get(r.subjectId)) ?? '(removed)',
      tier: r.tier,
      status: r.status,
      snapshot: r.snapshot,
      decidedBy: r.decidedById,
      reason: r.reason ?? null,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
    }));
  }

  async candidates(query: CandidatesQuery) {
    const { page, pageSize, skip } = parsePage(query);
    const where: Prisma.VerificationCandidateWhereInput = { ...(query.status ? { status: query.status } : {}), ...(query.subjectType ? { subjectType: query.subjectType } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.verificationCandidate.findMany({ where, orderBy: { createdAt: 'asc' }, skip, take: pageSize }),
      this.prisma.verificationCandidate.count({ where }),
    ]);
    return toPage(await this.candidateDto(rows), total, page, pageSize);
  }

  async decide(admin: AuthUser, id: string, approve: boolean, reason?: string, ip?: string) {
    const c = await this.prisma.verificationCandidate.findUnique({ where: { id } });
    if (!c) throw AppError.notFound('Candidate');
    if (c.status !== 'pending') throw AppError.conflict('ALREADY_DECIDED', 'This candidate was already decided');
    const type = c.subjectType as SubjectType;
    if (approve) {
      const progress = await this.evaluate(type, c.subjectId);
      if (!progress.tiers.find((t) => t.tier === c.tier)?.eligible) throw AppError.conflict('NO_LONGER_ELIGIBLE', 'The subject no longer meets the criteria for this tier');
      await this.setTier(type, c.subjectId, c.tier);
      if (type === 'brand') await this.prisma.brand.update({ where: { id: c.subjectId }, data: { verified: true, verifiedAt: new Date(), verifiedById: admin.userId } });
    }
    const updated = await this.prisma.verificationCandidate.update({ where: { id }, data: { status: approve ? 'approved' : 'rejected', decidedById: admin.userId, reason: reason ?? null, decidedAt: new Date() } });
    await this.audit.record({ actorId: admin.userId, action: approve ? 'verification.approve' : 'verification.reject', entityType: type, entityId: c.subjectId, ip, data: { tier: c.tier, reason } });
    const subject = await this.metrics(type, c.subjectId);
    for (const uid of subject.ownerUserIds) {
      await this.notifications.notify(uid, { type: 'system', title: approve ? `You are now ${c.tier.replace('_', ' ')}` : 'Verification update', body: approve ? 'Your new badge is live on your profile.' : (reason ?? 'Your verification request was not approved this time.'), deepLink: '/verification' });
    }
    return (await this.candidateDto([updated]))[0];
  }
}
