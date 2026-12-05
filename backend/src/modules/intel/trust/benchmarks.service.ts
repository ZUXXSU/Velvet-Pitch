import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { CreatorTier, SocialPlatform } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { mad, median, quantile } from '../lib/stats.js';
import { BENCHMARK_METRICS, MIN_PEERS, seedBenchmarks, TIER_ORDER, tierForFollowers, type BenchmarkMetric } from '../lib/tiers.js';
import { analyzeComments, type PeerStat } from '../lib/trust-formula.js';

type PeerMap = Partial<Record<BenchmarkMetric, PeerStat>>;

const CACHE_MS = 10 * 60_000;

@Injectable()
export class BenchmarksService implements OnModuleInit {
  private readonly logger = new Logger(BenchmarksService.name);
  private cache = new Map<string, { at: number; peers: PeerMap }>();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureSeeded();
    } catch (e) {
      this.logger.warn(`tier benchmark seeding skipped: ${(e as Error).message}`);
    }
  }

  async ensureSeeded(): Promise<number> {
    const rows = seedBenchmarks();
    const res = await this.prisma.tierBenchmark.createMany({
      data: rows.map((r) => ({
        platform: r.platform,
        tier: r.tier,
        metric: r.metric,
        median: r.median,
        p10: r.p10,
        p90: r.p90,
        p99: r.p99,
        mad: r.mad,
        sampleSize: 0,
        source: 'seed',
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async peersFor(platform: SocialPlatform, tier: CreatorTier): Promise<PeerMap> {
    const key = `${platform}|${tier}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.peers;
    const rows = await this.prisma.tierBenchmark.findMany({ where: { platform, tier } });
    const peers: PeerMap = {};
    for (const r of rows) {
      if ((BENCHMARK_METRICS as readonly string[]).includes(r.metric)) {
        peers[r.metric as BenchmarkMetric] = { median: r.median, mad: r.mad, p10: r.p10, p90: r.p90, p99: r.p99 };
      }
    }
    this.cache.set(key, { at: Date.now(), peers });
    return peers;
  }

  async list(): Promise<Array<{ platform: string; tier: string; metric: string; median: number; p10: number; p90: number; sampleSize: number; source: string; computedAt: string }>> {
    const rows = await this.prisma.tierBenchmark.findMany({ orderBy: [{ platform: 'asc' }, { tier: 'asc' }, { metric: 'asc' }] });
    return rows.map((r) => ({
      platform: r.platform,
      tier: r.tier,
      metric: r.metric,
      median: r.median,
      p10: r.p10,
      p90: r.p90,
      sampleSize: r.sampleSize,
      source: r.source,
      computedAt: r.computedAt.toISOString(),
    }));
  }

  async recompute(): Promise<{ updated: number; groups: number }> {
    await this.ensureSeeded();
    const accounts = await this.prisma.socialAccount.findMany({
      where: { status: 'active', connected: true, followers: { gt: 0 } },
      select: { id: true, platform: true, followers: true },
    });
    const values = new Map<string, Map<BenchmarkMetric, number[]>>();
    const push = (platform: string, tier: string, metric: BenchmarkMetric, v: number | null) => {
      if (v === null || !Number.isFinite(v)) return;
      const k = `${platform}|${tier}`;
      const m = values.get(k) ?? new Map<BenchmarkMetric, number[]>();
      const arr = m.get(metric) ?? [];
      arr.push(v);
      m.set(metric, arr);
      values.set(k, m);
    };

    for (const a of accounts) {
      const followers = a.followers ?? 0;
      const tier = tierForFollowers(followers);
      const posts = await this.prisma.mediaPost.findMany({
        where: { socialAccountId: a.id, postedAt: { lte: new Date(Date.now() - 86_400_000) } },
        orderBy: { postedAt: 'desc' },
        take: 12,
        select: {
          id: true,
          postedAt: true,
          views: true,
          reach: true,
          likes: true,
          comments: true,
          saves: true,
          shares: true,
          commentSamples: { select: { usernameHash: true, text: true, postedAt: true } },
        },
      });
      if (posts.length < 3) continue;
      const perf = posts.map((p) => (p.views > 0 ? p.views : p.reach)).filter((v): v is number => v !== null && v > 0);
      const inter = posts.map((p) => p.likes + p.comments + (p.saves ?? 0) + (p.shares ?? 0));
      push(a.platform, tier, 'reach_ratio', perf.length ? (median(perf) ?? 0) / followers : null);
      push(a.platform, tier, 'er_followers', median(inter) !== null ? (median(inter) as number) / followers : null);
      const erReach = posts
        .map((p) => {
          const d = p.views > 0 ? p.views : p.reach;
          return d && d > 0 ? (p.likes + p.comments + (p.saves ?? 0) + (p.shares ?? 0)) / d : null;
        })
        .filter((v): v is number => v !== null);
      push(a.platform, tier, 'er_reach', erReach.length ? median(erReach) : null);
      const ss = posts
        .filter((p) => p.saves !== null || p.shares !== null)
        .map((p) => {
          const i = p.likes + p.comments + (p.saves ?? 0) + (p.shares ?? 0);
          return i > 0 ? ((p.saves ?? 0) + (p.shares ?? 0)) / i : null;
        })
        .filter((v): v is number => v !== null);
      push(a.platform, tier, 'save_share_ratio', ss.length ? median(ss) : null);
      const lpc = posts.filter((p) => p.comments > 0).map((p) => p.likes / p.comments);
      push(a.platform, tier, 'likes_per_comment', lpc.length >= 3 ? median(lpc) : null);
      const comments = posts.flatMap((p) =>
        p.commentSamples.map((c) => ({ mediaId: p.id, mediaPostedAt: p.postedAt ?? c.postedAt, usernameHash: c.usernameHash, text: c.text, postedAt: c.postedAt })),
      );
      if (comments.length >= 20) push(a.platform, tier, 'comment_dup_rate', analyzeComments(comments).badRate);
    }

    let updated = 0;
    for (const platform of ['instagram', 'youtube'] as const) {
      for (const tier of TIER_ORDER) {
        const m = values.get(`${platform}|${tier}`);
        if (!m) continue;
        for (const metric of BENCHMARK_METRICS) {
          const xs = m.get(metric) ?? [];
          if (xs.length < MIN_PEERS) continue;
          const data = {
            median: median(xs) ?? 0,
            p10: quantile(xs, 0.1) ?? 0,
            p90: quantile(xs, 0.9) ?? 0,
            p99: quantile(xs, 0.99),
            mad: mad(xs) ?? 0,
            sampleSize: xs.length,
            source: 'computed',
            computedAt: new Date(),
          };
          await this.prisma.tierBenchmark.upsert({
            where: { platform_tier_metric: { platform, tier, metric } },
            create: { platform, tier, metric, ...data },
            update: data,
          });
          updated++;
        }
      }
    }
    this.cache.clear();
    return { updated, groups: values.size };
  }
}
