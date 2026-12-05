import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { AppError } from '../../common/errors.js';
import { FALLBACK_ER, FALLBACK_LPC, scoreAudience, type AudienceFlag, type AudienceFlagKey, type Benchmark } from './audience-quality.score.js';

export const AUDIENCE_QUEUE = 'trust' as const;
export const AUDIENCE_JOB = 'trustsafety.audience';

const DAY = 86_400_000;
const SEVERITY: Record<AudienceFlagKey, AudienceFlag['severity']> = {
  growth_spike: 'medium',
  sudden_drop: 'medium',
  low_engagement: 'medium',
  abnormally_high_engagement: 'medium',
  low_comment_ratio: 'low',
  suspicious_post_metrics: 'medium',
  insufficient_data: 'low',
};

@Injectable()
export class AudienceQualityService {
  private readonly log = new Logger(AudienceQualityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async benchmark(tier: string, metric: string, fallback: Benchmark): Promise<Benchmark> {
    const row = await this.prisma.tierBenchmark.findUnique({ where: { platform_tier_metric: { platform: 'instagram', tier, metric } } });
    return row ? { median: row.median, p10: row.p10, p90: row.p90 } : fallback;
  }

  async compute(creatorId: string) {
    const c = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { id: true, tier: true, followers: true, engagementRate: true } });
    if (!c) throw new AppError('CREATOR_NOT_FOUND', 'Creator not found', 404);
    const since = new Date(Date.now() - 90 * DAY);
    const [daily, snap, posts, er, lpc] = await Promise.all([
      this.prisma.followerDaily.findMany({ where: { creatorId, date: { gte: since } }, select: { date: true, followers: true }, orderBy: { date: 'asc' }, take: 400 }),
      this.prisma.profileSnapshot.findFirst({ where: { creatorId }, orderBy: { capturedAt: 'desc' }, select: { avgLikes: true, avgComments: true } }),
      this.prisma.trackedPost.findMany({
        where: { creatorId, snapshots: { some: {} } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { snapshots: { orderBy: { capturedAt: 'desc' }, take: 1, select: { views: true, likes: true, comments: true } } },
      }),
      this.benchmark(c.tier, 'er_followers', FALLBACK_ER[c.tier] ?? FALLBACK_ER.micro!),
      this.benchmark(c.tier, 'likes_per_comment', FALLBACK_LPC),
    ]);
    const byDate = new Map<string, number>();
    for (const d of daily) byDate.set(d.date.toISOString().slice(0, 10), (byDate.get(d.date.toISOString().slice(0, 10)) ?? 0) + d.followers);
    const result = scoreAudience({
      tier: c.tier,
      followers: c.followers,
      engagementRatePct: c.engagementRate,
      daily: [...byDate.entries()].map(([k, v]) => ({ date: new Date(k), followers: v })),
      avgLikes: snap?.avgLikes ?? null,
      avgComments: snap?.avgComments ?? null,
      posts: posts.flatMap((p) => p.snapshots),
      erBenchmark: er,
      likesPerCommentBenchmark: lpc,
    });
    const prev = await this.prisma.audienceQuality.findUnique({ where: { creatorId } });
    const reviewStatus = result.band === 'low' ? (prev && prev.reviewStatus !== 'none' ? prev.reviewStatus : 'pending') : prev?.reviewStatus === 'pending' ? 'none' : (prev?.reviewStatus ?? 'none');
    const data = { score: result.score, band: result.band, flags: result.flags.map((f) => f.key), signals: { ...result.signals, severities: Object.fromEntries(result.flags.map((f) => [f.key, f.severity])) }, reviewStatus, computedAt: new Date() };
    return this.prisma.audienceQuality.upsert({ where: { creatorId }, create: { creatorId, ...data }, update: data });
  }

  private dto(row: { creatorId: string; score: number; band: string; flags: string[]; signals: unknown; computedAt: Date }) {
    const signals = (row.signals ?? {}) as Record<string, unknown>;
    const sev = (signals.severities ?? {}) as Record<string, AudienceFlag['severity']>;
    const { severities: _s, ...rest } = signals;
    void _s;
    return {
      creatorId: row.creatorId,
      score: row.score,
      band: row.band,
      flags: row.flags.map((k) => ({ key: k, label: labelOf(k), severity: sev[k] ?? SEVERITY[k as AudienceFlagKey] ?? 'low' })),
      signals: rest,
      computedAt: row.computedAt.toISOString(),
    };
  }

  async get(creatorId: string) {
    const exists = await this.prisma.creator.findFirst({ where: { id: creatorId, deletedAt: null }, select: { id: true } });
    if (!exists) throw new AppError('CREATOR_NOT_FOUND', 'Creator not found', 404);
    let row = await this.prisma.audienceQuality.findUnique({ where: { creatorId } });
    if (!row || Date.now() - row.computedAt.getTime() > 2 * DAY) row = await this.compute(creatorId);
    return this.dto(row);
  }

  async adminList(q: { status: string; page: number; pageSize: number }) {
    const where = q.status === 'all' ? {} : { reviewStatus: q.status };
    const [rows, total] = await Promise.all([
      this.prisma.audienceQuality.findMany({ where, orderBy: [{ score: 'asc' }, { computedAt: 'desc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.audienceQuality.count({ where }),
    ]);
    const creators = await this.prisma.creator.findMany({ where: { id: { in: rows.map((r) => r.creatorId) } }, select: { id: true, name: true, handle: true, followers: true, tier: true } });
    const map = new Map(creators.map((c) => [c.id, c]));
    return {
      data: rows.map((r) => ({ ...this.dto(r), reviewStatus: r.reviewStatus, reviewNote: r.reviewNote, creatorName: map.get(r.creatorId)?.name ?? '', handle: map.get(r.creatorId)?.handle ?? null, followers: map.get(r.creatorId)?.followers ?? 0, tier: map.get(r.creatorId)?.tier ?? null })),
      meta: { page: q.page, pageSize: q.pageSize, total },
    };
  }

  async review(creatorId: string, decision: 'cleared' | 'confirmed', note: string | undefined, actorId: string) {
    const before = await this.prisma.audienceQuality.findUnique({ where: { creatorId } });
    if (!before) throw new AppError('NOT_FOUND', 'No audience score for this creator', 404);
    const row = await this.prisma.audienceQuality.update({ where: { creatorId }, data: { reviewStatus: decision, reviewNote: note ?? null, reviewedById: actorId, reviewedAt: new Date() } });
    await this.audit.record({ actorId, action: 'audience_quality.review', entityType: 'creator', entityId: creatorId, before: { reviewStatus: before.reviewStatus }, after: { reviewStatus: decision } });
    return { ...this.dto(row), reviewStatus: row.reviewStatus };
  }

  async runAll(): Promise<{ scored: number; flagged: number }> {
    let cursor: string | undefined;
    let scored = 0;
    let flagged = 0;
    for (;;) {
      const batch = await this.prisma.creator.findMany({ where: { deletedAt: null, status: 'active' }, select: { id: true }, orderBy: { id: 'asc' }, take: 200, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      if (!batch.length) break;
      for (const c of batch) {
        try {
          const r = await this.compute(c.id);
          scored++;
          if (r.band === 'low') flagged++;
        } catch (err) {
          this.log.warn(`audience score failed ${c.id}: ${(err as Error).message}`);
        }
      }
      cursor = batch[batch.length - 1]!.id;
    }
    return { scored, flagged };
  }
}

function labelOf(k: string): string {
  const map: Record<string, string> = {
    growth_spike: 'Unusual follower growth spike',
    sudden_drop: 'Sudden follower drop',
    low_engagement: 'Engagement well below tier benchmark',
    abnormally_high_engagement: 'Engagement abnormally above tier benchmark',
    low_comment_ratio: 'Very few comments for the likes received',
    suspicious_post_metrics: 'Tracked post numbers look inconsistent',
    insufficient_data: 'Not enough history to judge',
  };
  return map[k] ?? k;
}
