import { Injectable, Logger } from '@nestjs/common';
import type { CreatorTier, SocialPlatform } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import { mapLimit, toJson } from '../lib/http.js';
import { tierForFollowers } from '../lib/tiers.js';
import {
  bandFor,
  computeTrust,
  improvementHints,
  type CommentSample,
  type Demographics,
  type PostSample,
  type ReliabilityInput,
  type TrustBand,
  type TrustComponent,
  type TrustResult,
} from '../lib/trust-formula.js';
import { BenchmarksService } from './benchmarks.service.js';

export interface TrustBreakdownDto {
  score: number | null;
  band: TrustBand;
  confidence: number;
  components: Array<{ key: string; label: string; score: number; weight: number; peerMedian: number | null; value: number | null; reason: string }>;
  caps: string[];
  computedAt: string;
  reasons?: string[];
  override?: { score: number; reason: string; actorId: string; createdAt: string } | null;
  stale?: boolean;
  modelVersion?: string;
}

const DAY = 86_400_000;
const FRAUD_FLAG = 'fraud_upheld';

@Injectable()
export class TrustService {
  private readonly logger = new Logger(TrustService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly benchmarks: BenchmarksService,
    private readonly audit: AuditService,
  ) {}

  async runNightly(): Promise<{ computed: number; failed: number }> {
    const creators = await this.prisma.socialAccount.findMany({
      where: { status: { not: 'disconnected' } },
      distinct: ['creatorId'],
      select: { creatorId: true },
    });
    let computed = 0;
    let failed = 0;
    await mapLimit(creators, 4, async ({ creatorId }) => {
      try {
        await this.computeForCreator(creatorId);
        computed++;
      } catch (e) {
        failed++;
        this.logger.warn(`trust compute failed for ${creatorId}: ${(e as Error).message}`);
      }
    });
    return { computed, failed };
  }

  private async primaryAccount(creatorId: string) {
    const accounts = await this.prisma.socialAccount.findMany({
      where: { creatorId },
      include: { token: { select: { id: true } } },
    });
    const valid = (a: (typeof accounts)[number]) => a.connected && a.status === 'active' && Boolean(a.token);
    return (
      accounts.find((a) => a.platform === 'instagram' && valid(a)) ??
      accounts.find((a) => a.platform === 'youtube' && valid(a)) ??
      accounts.find((a) => a.platform === 'instagram') ??
      accounts[0] ??
      null
    );
  }

  private async reliability(creatorId: string): Promise<ReliabilityInput> {
    const apps = await this.prisma.application.findMany({
      where: { creatorId, status: { in: ['completed', 'withdrawn', 'live'] } },
      select: {
        status: true,
        decidedAt: true,
        campaign: { select: { deadline: true } },
        submissions: { orderBy: { createdAt: 'asc' }, take: 1, select: { createdAt: true } },
      },
    });
    let completed = 0;
    let onTime = 0;
    let dropped = 0;
    for (const a of apps) {
      if (a.status === 'completed' || a.status === 'live') {
        completed++;
        const first = a.submissions[0]?.createdAt;
        if (first && first.getTime() <= a.campaign.deadline.getTime() + DAY) onTime++;
      } else if (a.status === 'withdrawn' && a.decidedAt) {
        dropped++;
      }
    }
    const upheldDisputes12m = await this.prisma.discrepancy.count({
      where: { creatorId, status: 'resolved', resolvedAt: { gte: new Date(Date.now() - 365 * DAY) } },
    });
    return { completed, onTime, dropped, avgBrandRating: null, upheldDisputes12m };
  }

  private demographicsOf(json: unknown): Demographics | null {
    if (!json || typeof json !== 'object') return null;
    const d = json as Record<string, unknown>;
    const pick = (k: string): Record<string, number> | undefined => {
      const v = d[k];
      if (!v || typeof v !== 'object') return undefined;
      const out: Record<string, number> = {};
      for (const [key, val] of Object.entries(v as Record<string, unknown>)) if (typeof val === 'number') out[key] = val;
      return Object.keys(out).length ? out : undefined;
    };
    const country = pick('country');
    const age = pick('age');
    if (!country && !age) return null;
    return { ...(country ? { country } : {}), ...(age ? { age } : {}) };
  }

  async computeForCreator(creatorId: string): Promise<TrustResult> {
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { id: true, followers: true, flags: true } });
    if (!creator) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    const account = await this.primaryAccount(creatorId);
    const now = new Date();
    const platform: SocialPlatform = (account?.platform as SocialPlatform | undefined) ?? 'instagram';
    const followers = account?.followers ?? creator.followers;
    const tier: CreatorTier = tierForFollowers(followers);

    const posts = account
      ? await this.prisma.mediaPost.findMany({
          where: { socialAccountId: account.id, postedAt: { lte: new Date(now.getTime() - DAY) } },
          orderBy: { postedAt: 'desc' },
          take: 12,
          include: { commentSamples: { select: { usernameHash: true, text: true, postedAt: true } } },
        })
      : [];
    const allRecent = account
      ? await this.prisma.mediaPost.findMany({
          where: { socialAccountId: account.id, postedAt: { gte: new Date(now.getTime() - 120 * DAY), lte: new Date(now.getTime() - DAY) } },
          select: { postedAt: true, mediaType: true, views: true, reach: true, likes: true, comments: true, saves: true, shares: true },
        })
      : [];
    const toSample = (p: { postedAt: Date | null; mediaType: string | null; views: number; reach: number | null; likes: number; comments: number; saves: number | null; shares: number | null }): PostSample => ({
      postedAt: p.postedAt ?? now,
      mediaType: p.mediaType ?? 'unknown',
      views: p.views > 0 ? p.views : null,
      reach: p.reach,
      likes: p.likes,
      comments: p.comments,
      saves: p.saves,
      shares: p.shares,
    });
    const series = account
      ? await this.prisma.followerDaily.findMany({
          where: { socialAccountId: account.id, date: { gte: new Date(now.getTime() - 120 * DAY) } },
          orderBy: { date: 'asc' },
          select: { date: true, followers: true },
        })
      : [];
    const snapshot = account
      ? await this.prisma.profileSnapshot.findFirst({
          where: { socialAccountId: account.id },
          orderBy: { capturedAt: 'desc' },
          select: { demographics: true, capturedAt: true },
        })
      : null;
    const comments: CommentSample[] = posts.flatMap((p) =>
      p.commentSamples.map((c) => ({ mediaId: p.id, mediaPostedAt: p.postedAt ?? c.postedAt, usernameHash: c.usernameHash, text: c.text, postedAt: c.postedAt })),
    );
    const insightsAsOf =
      posts.reduce<Date | null>((m, p) => (p.insightsAt && (!m || p.insightsAt > m) ? p.insightsAt : m), null) ?? snapshot?.capturedAt ?? null;
    const previousRow = await this.prisma.trustScore.findFirst({
      where: { creatorId, isOverride: false },
      orderBy: { seq: 'desc' },
      select: { score: true, band: true, computedAt: true },
    });
    const peers = await this.benchmarks.peersFor(platform, tier);

    const result = computeTrust({
      platform,
      tier,
      followers,
      posts: allRecent.length >= posts.length ? allRecent.map(toSample) : posts.map(toSample),
      followerSeries: series.map((s) => ({ day: s.date, followers: s.followers })),
      demographics: this.demographicsOf(snapshot?.demographics),
      declaredMarket: 'IN',
      comments,
      reliability: await this.reliability(creatorId),
      peers,
      insightsAsOf,
      hasValidToken: Boolean(account && account.connected && account.status === 'active' && account.token),
      upheldFraud: creator.flags.includes(FRAUD_FLAG),
      previous: previousRow ? { score: previousRow.score, band: previousRow.band as TrustBand, computedAt: previousRow.computedAt } : null,
      now,
    });

    const override = await this.activeOverride(creatorId);
    await this.persist(creatorId, result, insightsAsOf, override);
    return result;
  }

  private async activeOverride(creatorId: string) {
    const o = await this.prisma.trustOverride.findFirst({ where: { creatorId, active: true }, orderBy: { createdAt: 'desc' } });
    if (o?.expiresAt && o.expiresAt.getTime() < Date.now()) {
      await this.prisma.trustOverride.update({ where: { id: o.id }, data: { active: false, revokedAt: new Date() } });
      return null;
    }
    return o;
  }

  private async nextSeq(creatorId: string): Promise<number> {
    const last = await this.prisma.trustScore.findFirst({ where: { creatorId }, orderBy: { seq: 'desc' }, select: { seq: true } });
    return (last?.seq ?? 0) + 1;
  }

  private async persist(
    creatorId: string,
    r: TrustResult,
    dataAsOf: Date | null,
    override: { id: string; score: number } | null,
  ): Promise<void> {
    const seq = await this.nextSeq(creatorId);
    await this.prisma.trustScore.create({
      data: {
        creatorId,
        seq,
        version: r.modelVersion,
        score: r.score,
        band: r.band,
        confidence: r.confidence,
        components: toJson(r.components),
        caps: r.caps,
        reasons: toJson(r.reasons),
        rawScore: r.rawScore,
        authenticity: r.authenticity,
        reliability: r.reliability,
        freshness: r.freshness,
        stale: r.stale,
        dataAsOf,
        isOverride: false,
      },
    });
    const published = override ? override.score : r.score;
    await this.prisma.creator.update({
      where: { id: creatorId },
      data: { trustScore: published, trustBand: override ? bandFor(override.score) : r.band },
    });
  }

  async getBreakdown(creatorId: string): Promise<TrustBreakdownDto> {
    let latest = await this.prisma.trustScore.findFirst({ where: { creatorId, isOverride: false }, orderBy: { seq: 'desc' } });
    if (!latest) {
      await this.computeForCreator(creatorId);
      latest = await this.prisma.trustScore.findFirst({ where: { creatorId, isOverride: false }, orderBy: { seq: 'desc' } });
    }
    if (!latest) throw new AppError('NOT_FOUND', 'Trust score unavailable', 404);
    const override = await this.activeOverride(creatorId);
    const components = (Array.isArray(latest.components) ? latest.components : []) as unknown as TrustComponent[];
    const reasons = (Array.isArray(latest.reasons) ? latest.reasons : []) as unknown as string[];
    return {
      score: override ? override.score : latest.score,
      band: override ? bandFor(override.score) : (latest.band as TrustBand),
      confidence: latest.confidence,
      components: components.map((c) => ({
        key: c.key,
        label: c.label,
        score: c.score,
        weight: c.weight,
        peerMedian: c.peerMedian,
        value: c.value,
        reason: c.reason,
      })),
      caps: override ? [...latest.caps, 'admin_override'] : latest.caps,
      computedAt: latest.computedAt.toISOString(),
      reasons,
      override: override
        ? { score: override.score, reason: override.reason, actorId: override.actorId, createdAt: override.createdAt.toISOString() }
        : null,
      stale: latest.stale,
      modelVersion: latest.version,
    };
  }

  async creatorSummary(creatorId: string): Promise<{ score: number | null; band: TrustBand; hints: string[]; computedAt: string | null }> {
    const b = await this.getBreakdown(creatorId).catch(() => null);
    if (!b) return { score: null, band: 'unverified', hints: [], computedAt: null };
    return { score: b.score, band: b.band, hints: improvementHints(b.components), computedAt: b.computedAt };
  }

  async override(
    creatorId: string,
    score: number,
    reason: string,
    actor: { userId: string; ip?: string },
  ): Promise<TrustBreakdownDto> {
    if (!Number.isInteger(score) || score < 0 || score > 100) throw new AppError('VALIDATION_FAILED', 'score must be an integer 0–100', 400);
    if (!reason || reason.trim().length < 5) throw new AppError('VALIDATION_FAILED', 'A reason (min 5 characters) is required', 400);
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { trustScore: true, trustBand: true } });
    if (!creator) throw new AppError('NOT_FOUND', 'Creator not found', 404);
    const band = bandFor(score);
    const seq = await this.nextSeq(creatorId);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.trustOverride.updateMany({ where: { creatorId, active: true }, data: { active: false, revokedAt: new Date() } });
      const o = await tx.trustOverride.create({
        data: { creatorId, score, previousScore: creator.trustScore, reason: reason.trim(), actorId: actor.userId },
      });
      await tx.trustScore.create({
        data: {
          creatorId,
          seq,
          version: 'override',
          score,
          band,
          confidence: 1,
          components: toJson([]),
          caps: ['admin_override'],
          reasons: toJson([reason.trim()]),
          isOverride: true,
          overrideReason: reason.trim(),
          overriddenById: actor.userId,
          overrideId: o.id,
        },
      });
      await tx.creator.update({ where: { id: creatorId }, data: { trustScore: score, trustBand: band } });
      return o;
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'trust.override',
      entityType: 'creator',
      entityId: creatorId,
      before: { trustScore: creator.trustScore, trustBand: creator.trustBand },
      after: { trustScore: score, trustBand: band, reason: reason.trim(), overrideId: created.id },
      ...(actor.ip ? { ip: actor.ip } : {}),
    });
    return this.getBreakdown(creatorId);
  }

  async clearOverride(creatorId: string, actor: { userId: string; ip?: string }): Promise<TrustBreakdownDto> {
    const active = await this.prisma.trustOverride.findFirst({ where: { creatorId, active: true } });
    if (!active) throw new AppError('NOT_FOUND', 'No active override', 404);
    await this.prisma.trustOverride.update({ where: { id: active.id }, data: { active: false, revokedAt: new Date() } });
    const latest = await this.prisma.trustScore.findFirst({ where: { creatorId, isOverride: false }, orderBy: { seq: 'desc' } });
    await this.prisma.creator.update({
      where: { id: creatorId },
      data: { trustScore: latest?.score ?? null, trustBand: latest?.band ?? 'unverified' },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'trust.override_cleared',
      entityType: 'creator',
      entityId: creatorId,
      before: { trustScore: active.score },
      after: { trustScore: latest?.score ?? null },
      ...(actor.ip ? { ip: actor.ip } : {}),
    });
    return this.getBreakdown(creatorId);
  }
}
