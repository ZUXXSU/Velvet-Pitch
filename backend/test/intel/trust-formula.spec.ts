import { describe, expect, it } from 'vitest';
import { seedBenchmarks, tierForFollowers } from '../../src/modules/intel/lib/tiers.js';
import {
  analyzeComments,
  analyzeGrowth,
  bandFor,
  bandWithHysteresis,
  computeTrust,
  freshnessFactor,
  isGenericComment,
  reliabilityScore,
  type PeerStat,
  type PostSample,
  type TrustInputs,
} from '../../src/modules/intel/lib/trust-formula.js';
import { median, robustZ, scoreHigherBetter, scoreTwoSided } from '../../src/modules/intel/lib/stats.js';

const D = 86_400_000;
const now = new Date('2026-11-24T00:00:00Z');

function peers(): TrustInputs['peers'] {
  const out: Record<string, PeerStat> = {};
  for (const r of seedBenchmarks().filter((b) => b.platform === 'instagram' && b.tier === 'micro')) {
    out[r.metric] = { median: r.median, mad: r.mad, p10: r.p10, p90: r.p90, p99: r.p99 };
  }
  return out;
}

function posts(n: number, followers: number, reachRatio: number): PostSample[] {
  return Array.from({ length: n }, (_, i) => {
    const reach = Math.round(followers * reachRatio);
    return {
      postedAt: new Date(now.getTime() - (i + 2) * D),
      mediaType: 'REELS',
      views: reach,
      reach,
      likes: Math.round(reach * 0.07),
      comments: Math.round(reach * 0.0015),
      saves: Math.round(reach * 0.006),
      shares: Math.round(reach * 0.004),
    };
  });
}

function series(days: number, start: number, perDay: number, spikeAt?: number, spike = 0) {
  let f = start;
  return Array.from({ length: days }, (_, i) => {
    f += perDay + (i === spikeAt ? spike : 0);
    return { day: new Date(now.getTime() - (days - i) * D), followers: f };
  });
}

function base(overrides: Partial<TrustInputs> = {}): TrustInputs {
  return {
    platform: 'instagram',
    tier: 'micro',
    followers: 50_000,
    posts: posts(12, 50_000, 0.25),
    followerSeries: series(60, 48_000, 30),
    demographics: { country: { IN: 0.85, US: 0.05 }, age: { '18-24': 0.4, '25-34': 0.4, '13-17': 0.05 } },
    declaredMarket: 'IN',
    comments: [],
    reliability: { completed: 0, onTime: 0, dropped: 0, avgBrandRating: null, upheldDisputes12m: 0 },
    peers: peers(),
    insightsAsOf: new Date(now.getTime() - D),
    hasValidToken: true,
    upheldFraud: false,
    previous: null,
    now,
    ...overrides,
  };
}

describe('stats', () => {
  it('robust z and mappings', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(robustZ(2, 1, 1 / 1.4826)).toBeCloseTo(1);
    expect(scoreHigherBetter(0)).toBe(50);
    expect(scoreHigherBetter(5)).toBe(100);
    expect(scoreTwoSided(0.5)).toBe(100);
    expect(scoreTwoSided(3)).toBe(60);
  });
});

describe('tiers', () => {
  it('maps followers to tiers', () => {
    expect(tierForFollowers(500)).toBe('nano');
    expect(tierForFollowers(10_000)).toBe('micro');
    expect(tierForFollowers(100_000)).toBe('macro');
    expect(tierForFollowers(500_000)).toBe('mega');
    expect(tierForFollowers(1_000_000)).toBe('celebrity');
  });

  it('seeds every platform/tier/metric', () => {
    expect(seedBenchmarks()).toHaveLength(2 * 5 * 6);
  });
});

describe('reliability', () => {
  it('uses prior 70 with no campaigns', () => {
    expect(reliabilityScore({ completed: 0, onTime: 0, dropped: 0, avgBrandRating: null, upheldDisputes12m: 0 }).score).toBe(70);
  });

  it('shrinks toward 70 with k = 3', () => {
    const r = reliabilityScore({ completed: 3, onTime: 3, dropped: 0, avgBrandRating: 5, upheldDisputes12m: 0 });
    expect(r.raw).toBe(100);
    expect(r.score).toBe(85);
  });

  it('applies dispute penalty', () => {
    const r = reliabilityScore({ completed: 10, onTime: 10, dropped: 0, avgBrandRating: 5, upheldDisputes12m: 2 });
    expect(r.raw).toBe(90);
  });
});

describe('freshness and bands', () => {
  it('decays linearly between 7 and 30 days', () => {
    expect(freshnessFactor(new Date(now.getTime() - 2 * D), now).factor).toBe(1);
    expect(freshnessFactor(new Date(now.getTime() - 30 * D), now).factor).toBeCloseTo(0.85);
    expect(freshnessFactor(new Date(now.getTime() - 40 * D), now).stale).toBe(true);
  });

  it('bands and hysteresis', () => {
    expect(bandFor(85)).toBe('excellent');
    expect(bandFor(70)).toBe('good');
    expect(bandFor(55)).toBe('review');
    expect(bandFor(10)).toBe('high_risk');
    expect(bandFor(null)).toBe('unverified');
    expect(bandWithHysteresis(79, 'excellent')).toBe('excellent');
    expect(bandWithHysteresis(76, 'excellent')).toBe('good');
  });
});

describe('growth analysis', () => {
  it('flags an unexplained spike', () => {
    const g = analyzeGrowth(series(40, 10_000, 20, 30, 4000), posts(12, 10_000, 0.2));
    expect(g.spikes.filter((s) => !s.explained)).toHaveLength(1);
  });

  it('does not flag steady growth', () => {
    expect(analyzeGrowth(series(40, 10_000, 20), []).spikes).toHaveLength(0);
  });
});

describe('comments', () => {
  it('detects generic and emoji-only comments', () => {
    expect(isGenericComment('🔥🔥🔥')).toBe(true);
    expect(isGenericComment('Nice pic!!!')).toBe(true);
    expect(isGenericComment('Where did you buy this jacket? Need the link')).toBe(false);
  });

  it('detects pod signature', () => {
    const mk = (m: number, u: string, minutes: number, text: string) => ({
      mediaId: `m${m}`,
      mediaPostedAt: new Date(0),
      usernameHash: u,
      text,
      postedAt: new Date(minutes * 60_000),
    });
    const sample = [0, 1, 2, 3].flatMap((m) => [mk(m, 'a', 1, 'great post'), mk(m, 'b', 2, 'amazing content bro'), mk(m, `x${m}`, 60, 'love the colour grading here')]);
    const a = analyzeComments(sample);
    expect(a.podRate).toBeGreaterThan(0.5);
    expect(a.duplicateRate).toBeGreaterThan(0.5);
  });
});

describe('computeTrust', () => {
  it('scores a healthy creator in a good band', () => {
    const r = computeTrust(base());
    expect(r.score).not.toBeNull();
    expect(r.score!).toBeGreaterThanOrEqual(65);
    expect(r.components).toHaveLength(7);
    expect(r.components.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1, 5);
  });

  it('is unverified without a valid token', () => {
    const r = computeTrust(base({ hasValidToken: false }));
    expect(r.score).toBeNull();
    expect(r.band).toBe('unverified');
  });

  it('caps upheld fraud at 30', () => {
    expect(computeTrust(base({ upheldFraud: true })).score).toBeLessThanOrEqual(30);
  });

  it('caps two unexplained spikes at 55', () => {
    let s = series(80, 40_000, 25, 40, 6000);
    s = s.map((p, i) => (i >= 60 ? { ...p, followers: p.followers + 7000 } : p));
    const r = computeTrust(base({ followerSeries: s }));
    expect(r.unexplainedSpikes90d).toBeGreaterThanOrEqual(2);
    expect(r.score!).toBeLessThanOrEqual(55);
  });

  it('limits change to ±10 per day', () => {
    const r = computeTrust(base({ previous: { score: 40, band: 'high_risk', computedAt: new Date(now.getTime() - D) } }));
    expect(r.score).toBe(50);
  });

  it('penalises low reach vs peers', () => {
    const healthy = computeTrust(base());
    const weak = computeTrust(base({ posts: posts(12, 50_000, 0.02) }));
    const reach = (x: typeof healthy) => x.components.find((c) => c.key === 'reach')!.score;
    expect(reach(weak)).toBeLessThan(reach(healthy));
  });
});
