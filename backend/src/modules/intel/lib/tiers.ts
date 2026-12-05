import type { CreatorTier, SocialPlatform } from '@velvet/shared';

export const TIER_ORDER: readonly CreatorTier[] = ['nano', 'micro', 'macro', 'mega', 'celebrity'];

export function tierForFollowers(followers: number): CreatorTier {
  if (followers >= 1_000_000) return 'celebrity';
  if (followers >= 500_000) return 'mega';
  if (followers >= 100_000) return 'macro';
  if (followers >= 10_000) return 'micro';
  return 'nano';
}

export const MIN_PEERS = 50;

export const BENCHMARK_METRICS = [
  'er_followers',
  'reach_ratio',
  'er_reach',
  'save_share_ratio',
  'likes_per_comment',
  'comment_dup_rate',
] as const;
export type BenchmarkMetric = (typeof BENCHMARK_METRICS)[number];

export interface BenchmarkRow {
  platform: SocialPlatform;
  tier: CreatorTier;
  metric: BenchmarkMetric;
  median: number;
  p10: number;
  p90: number;
  p99: number | null;
  mad: number;
}

export function madFromSpread(p10: number, p90: number): number {
  return Math.max(0, p90 - p10) / (2 * 1.2816 * 1.4826);
}

type Seed = Record<CreatorTier, [median: number, p10: number, p90: number]>;

const SEEDS: Record<SocialPlatform, Partial<Record<BenchmarkMetric, Seed>>> = {
  instagram: {

    er_followers: {
      nano: [0.06, 0.04, 0.1],
      micro: [0.035, 0.02, 0.05],
      macro: [0.025, 0.015, 0.035],
      mega: [0.015, 0.01, 0.025],
      celebrity: [0.008, 0.005, 0.015],
    },

    reach_ratio: {
      nano: [0.35, 0.15, 0.8],
      micro: [0.25, 0.1, 0.6],
      macro: [0.18, 0.08, 0.45],
      mega: [0.14, 0.06, 0.35],
      celebrity: [0.1, 0.04, 0.3],
    },

    er_reach: {
      nano: [0.12, 0.05, 0.25],
      micro: [0.1, 0.04, 0.2],
      macro: [0.08, 0.035, 0.17],
      mega: [0.07, 0.03, 0.15],
      celebrity: [0.06, 0.025, 0.13],
    },
    save_share_ratio: {
      nano: [0.08, 0.02, 0.2],
      micro: [0.08, 0.02, 0.2],
      macro: [0.09, 0.025, 0.22],
      mega: [0.09, 0.025, 0.22],
      celebrity: [0.1, 0.03, 0.25],
    },
    likes_per_comment: {
      nano: [35, 15, 90],
      micro: [45, 20, 100],
      macro: [55, 25, 120],
      mega: [65, 30, 140],
      celebrity: [80, 35, 180],
    },
    comment_dup_rate: {
      nano: [0.12, 0.03, 0.3],
      micro: [0.12, 0.03, 0.3],
      macro: [0.15, 0.05, 0.35],
      mega: [0.15, 0.05, 0.35],
      celebrity: [0.18, 0.06, 0.4],
    },
  },
  youtube: {
    er_followers: {
      nano: [0.05, 0.03, 0.09],
      micro: [0.04, 0.02, 0.07],
      macro: [0.03, 0.015, 0.05],
      mega: [0.025, 0.012, 0.04],
      celebrity: [0.012, 0.006, 0.025],
    },
    reach_ratio: {
      nano: [0.3, 0.1, 0.9],
      micro: [0.2, 0.07, 0.6],
      macro: [0.12, 0.04, 0.4],
      mega: [0.08, 0.03, 0.3],
      celebrity: [0.05, 0.02, 0.2],
    },

    er_reach: {
      nano: [0.045, 0.02, 0.09],
      micro: [0.04, 0.018, 0.08],
      macro: [0.035, 0.015, 0.07],
      mega: [0.03, 0.012, 0.06],
      celebrity: [0.025, 0.01, 0.05],
    },
    save_share_ratio: {
      nano: [0.02, 0.005, 0.06],
      micro: [0.02, 0.005, 0.06],
      macro: [0.02, 0.005, 0.06],
      mega: [0.02, 0.005, 0.06],
      celebrity: [0.02, 0.005, 0.06],
    },
    likes_per_comment: {
      nano: [20, 8, 60],
      micro: [30, 10, 80],
      macro: [40, 15, 110],
      mega: [50, 18, 130],
      celebrity: [60, 20, 160],
    },
    comment_dup_rate: {
      nano: [0.1, 0.03, 0.28],
      micro: [0.1, 0.03, 0.28],
      macro: [0.12, 0.04, 0.3],
      mega: [0.12, 0.04, 0.3],
      celebrity: [0.15, 0.05, 0.35],
    },
  },
};

export function seedBenchmarks(): BenchmarkRow[] {
  const rows: BenchmarkRow[] = [];
  for (const platform of ['instagram', 'youtube'] as const) {
    const metrics = SEEDS[platform];
    for (const metric of BENCHMARK_METRICS) {
      const seed = metrics[metric];
      if (!seed) continue;
      for (const tier of TIER_ORDER) {
        const [median, p10, p90] = seed[tier];
        rows.push({ platform, tier, metric, median, p10, p90, p99: median + (p90 - median) * 2.5, mad: madFromSpread(p10, p90) });
      }
    }
  }
  return rows;
}
