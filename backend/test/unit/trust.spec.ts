import { describe, expect, it } from 'vitest';
import { avatarFallback } from '../../src/modules/marketplace/mappers.js';
import { pageNameKey } from '../../src/modules/marketplace/pages/pages.service.js';
import { nextCredibility, reportDueAt } from '../../src/modules/marketplace/trust/reports.service.js';
import { dealWeight, overallOf, weightedAverage } from '../../src/modules/marketplace/trust/reviews.service.js';
import { DEFAULT_THRESHOLDS, enforcementBodySchema, reportBodySchema, thresholdsSchema } from '../../src/modules/marketplace/trust/trust.schemas.js';
import { evaluateRule, highestEligible, tiersProgress, type SubjectMetrics } from '../../src/modules/marketplace/trust/verification.service.js';

const strong: SubjectMetrics = {
  kycOrGstVerified: true,
  kycVerified: true,
  completedCampaigns: 25,
  avgRating: 4.7,
  ratings: 40,
  upheldReports90d: 0,
  disputeRatePct: 0,
  accountAgeDays: 400,
};

describe('page names and avatars', () => {
  it('reserves names ignoring case and whitespace', () => {
    expect(pageNameKey('Nike India')).toBe(pageNameKey('  nIKE   india '));
    expect(pageNameKey('Nike India')).not.toBe(pageNameKey('Nike-India'));
  });

  it('builds stable initials and hue seeds', () => {
    const a = avatarFallback('0190f0f0-0000-7000-8000-000000000001', 'Kaya Cosmetics');
    expect(a.initials).toBe('KC');
    expect(a.hue).toBeGreaterThanOrEqual(0);
    expect(a.hue).toBeLessThan(360);
    expect(avatarFallback('0190f0f0-0000-7000-8000-000000000001', 'Kaya Cosmetics')).toEqual(a);
    expect(avatarFallback('x', 'boltride').initials).toBe('BO');
    expect(avatarFallback('x', '!!!').initials).toBe('?');
  });
});

describe('reports', () => {
  it('sets SLA by reason urgency', () => {
    const t = new Date('2026-11-27T00:00:00Z');
    expect(reportDueAt('fraud', t).toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(reportDueAt('spam', t).toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });

  it('moves credibility within bounds', () => {
    expect(nextCredibility(0.5, true)).toBe(0.6);
    expect(nextCredibility(0.5, false)).toBe(0.45);
    expect(nextCredibility(0.95, true)).toBe(1);
    expect(nextCredibility(0.12, false)).toBe(0.1);
  });

  it('validates report and enforcement bodies', () => {
    expect(reportBodySchema.safeParse({ targetType: 'page', targetId: '0190f0f0-0000-7000-8000-000000000001', reason: 'fraud' }).success).toBe(true);
    expect(reportBodySchema.safeParse({ targetType: 'page', targetId: '0190f0f0-0000-7000-8000-000000000001', reason: 'rude' }).success).toBe(false);
    expect(reportBodySchema.safeParse({ targetType: 'page', targetId: '0190f0f0-0000-7000-8000-000000000001', reason: 'ip', evidenceUrls: Array(6).fill('https://x.test/a') }).success).toBe(false);
    expect(enforcementBodySchema.safeParse({ targetType: 'brand', targetId: '0190f0f0-0000-7000-8000-000000000001', action: 'terminate', reason: 'short' }).success).toBe(false);
    expect(enforcementBodySchema.parse({ targetType: 'brand', targetId: '0190f0f0-0000-7000-8000-000000000001', action: 'terminate', reason: 'Repeated non payment to creators' }).appealable).toBe(true);
  });
});

describe('ratings', () => {
  it('averages scores and weights by deal size', () => {
    expect(overallOf({ a: 5, b: 4, c: 4 })).toBe(4.33);
    expect(dealWeight(null)).toBe(1);
    expect(dealWeight(50_000)).toBe(1);
    expect(dealWeight(1_000_000)).toBe(10);
    expect(weightedAverage([])).toEqual({ average: null, count: 0 });
    expect(weightedAverage([{ overall: 5, weight: 9 }, { overall: 1, weight: 1 }])).toEqual({ average: 4.6, count: 2 });
  });
});

describe('verification engine', () => {
  it('default thresholds validate', () => {
    expect(thresholdsSchema.safeParse(DEFAULT_THRESHOLDS).success).toBe(true);
  });

  it('reports met and unmet criteria', () => {
    const c = evaluateRule(DEFAULT_THRESHOLDS.brand.trusted, { ...strong, avgRating: 4.0, accountAgeDays: 10 });
    expect(c.find((x) => x.key === 'minAvgRating')).toMatchObject({ met: false, required: 4.2, actual: 4.0 });
    expect(c.find((x) => x.key === 'minAccountAgeDays')?.met).toBe(false);
    expect(c.find((x) => x.key === 'completedCampaigns')?.met).toBe(true);
  });

  it('picks the highest consecutive eligible tier', () => {
    expect(highestEligible(tiersProgress('brand', DEFAULT_THRESHOLDS, strong))).toBe('top_brand');
    expect(highestEligible(tiersProgress('brand', DEFAULT_THRESHOLDS, { ...strong, disputeRatePct: 1.5 }))).toBe('trusted');
    expect(highestEligible(tiersProgress('brand', DEFAULT_THRESHOLDS, { ...strong, upheldReports90d: 1 }))).toBe('verified');
    expect(highestEligible(tiersProgress('brand', DEFAULT_THRESHOLDS, { ...strong, kycOrGstVerified: false }))).toBeNull();
    expect(highestEligible(tiersProgress('creator', DEFAULT_THRESHOLDS, strong))).toBe('pro');
    expect(highestEligible(tiersProgress('creator', DEFAULT_THRESHOLDS, { ...strong, ratings: 3 }))).toBe('rising');
  });
});
