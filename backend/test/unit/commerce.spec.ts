import { describe, expect, it } from 'vitest';
import { PERIODS, periodPrice } from '../../src/modules/money/commerce/commerce.constants.js';
import { allows } from '../../src/modules/money/commerce/entitlements.service.js';
import { assertBalanced, planSpend } from '../../src/modules/money/commerce/ledger.service.js';
import { bonusGemsOf, couponDiscount, gstOfInclusive } from '../../src/modules/money/commerce/store.service.js';
import { addMonths, prorationCredit } from '../../src/modules/money/commerce/subscriptions.service.js';
import { boostCost, interleave, unusedShare } from '../../src/modules/money/commerce/boosts.service.js';
import { istDay, nextStreak, referralCode, streakReward } from '../../src/modules/money/commerce/growth.service.js';
import { mrrOf } from '../../src/modules/money/commerce/admin-store.service.js';

const DAY = 86_400_000;

describe('gem ledger', () => {
  it('rejects unbalanced or degenerate transactions', () => {
    expect(() => assertBalanced([{ amount: 10 }, { amount: -10 }])).not.toThrow();
    expect(() => assertBalanced([{ amount: 10 }, { amount: -9 }])).toThrow();
    expect(() => assertBalanced([{ amount: 10 }])).toThrow();
    expect(() => assertBalanced([{ amount: 0 }, { amount: 0 }])).toThrow();
    expect(() => assertBalanced([{ amount: 1.5 }, { amount: -1.5 }])).toThrow();
  });

  it('spends promo lots first, earliest expiry first, then paid', () => {
    const plan = planSpend([{ id: 'a', remaining: 30 }, { id: 'b', remaining: 50 }], 100, 60);
    expect(plan).toEqual({ fromLots: [{ id: 'a', take: 30 }, { id: 'b', take: 30 }], promo: 60, paid: 0 });
    expect(planSpend([{ id: 'a', remaining: 10 }], 100, 60)).toEqual({ fromLots: [{ id: 'a', take: 10 }], promo: 10, paid: 50 });
    expect(() => planSpend([{ id: 'a', remaining: 10 }], 20, 60)).toThrow(/Not enough gems/);
  });
});

describe('pricing', () => {
  it('gives yearly the biggest discount', () => {
    const prices = PERIODS.map((p) => periodPrice(49900, p));
    expect(prices[0]).toEqual({ listPricePaise: 49900, pricePaise: 49900 });
    const perMonth = prices.map((p, i) => p.pricePaise / [1, 3, 6, 12][i]!);
    expect(perMonth[3]).toBeLessThan(perMonth[2]!);
    expect(perMonth[2]).toBeLessThan(perMonth[1]!);
    expect(prices[3]!.pricePaise).toBe(479000);
  });

  it('computes bonuses, coupons and inclusive GST', () => {
    expect(bonusGemsOf(500, 10)).toBe(50);
    expect(bonusGemsOf(1000, 25)).toBe(250);
    expect(couponDiscount({ kind: 'percent', value: 20 }, 84900)).toBe(16980);
    expect(couponDiscount({ kind: 'percent', value: 150 }, 1000)).toBe(1000);
    expect(couponDiscount({ kind: 'flat', value: 5000 }, 3000)).toBe(3000);
    expect(gstOfInclusive(11800)).toBe(1800);
  });

  it('prorates the unused part of a period', () => {
    const start = new Date('2026-11-01T00:00:00Z');
    const end = new Date('2026-12-01T00:00:00Z');
    expect(prorationCredit(30000, start, end, new Date('2026-11-16T00:00:00Z'))).toBe(15000);
    expect(prorationCredit(30000, start, end, end)).toBe(0);
    expect(prorationCredit(30000, start, end, new Date('2026-10-01T00:00:00Z'))).toBe(30000);
    expect(addMonths(new Date('2026-01-15T00:00:00Z'), 12).toISOString()).toBe('2027-01-15T00:00:00.000Z');
  });
});

describe('entitlements', () => {
  it('treats -1 as unlimited and checks counts', () => {
    expect(allows(true)).toBe(true);
    expect(allows(false)).toBe(false);
    expect(allows(3, 3)).toBe(true);
    expect(allows(3, 4)).toBe(false);
    expect(allows(-1, 1000)).toBe(true);
    expect(allows(0)).toBe(false);
    expect(allows(undefined)).toBe(false);
  });
});

describe('boosts', () => {
  it('prices fixed and auction boosts', () => {
    expect(boostCost({ pricing: 'fixed', gemsPerDay: 30, minBidGemsPerDay: null }, 7)).toEqual({ perDay: 30, total: 210 });
    expect(boostCost({ pricing: 'auction', gemsPerDay: 40, minBidGemsPerDay: 25 }, 3, 60)).toEqual({ perDay: 60, total: 180 });
    expect(boostCost({ pricing: 'auction', gemsPerDay: 40, minBidGemsPerDay: 25 }, 3, 10)).toEqual({ perDay: 25, total: 75 });
  });

  it('refunds the unused share and interleaves sponsored slots', () => {
    const s = new Date(0);
    const e = new Date(10 * DAY);
    expect(unusedShare(100, s, e, new Date(3 * DAY))).toBe(70);
    expect(unusedShare(100, s, e, new Date(-1))).toBe(100);
    expect(unusedShare(100, s, e, e)).toBe(0);
    expect(interleave([1, 2, 3, 4, 5], [9, 8], [2, 4])).toEqual([1, 2, 9, 3, 8, 4, 5]);
    expect(interleave([1], [9], [2])).toEqual([1]);
  });
});

describe('growth', () => {
  it('tracks daily streaks in IST', () => {
    const d1 = istDay(new Date('2026-11-26T20:00:00Z'));
    expect(d1.toISOString().slice(0, 10)).toBe('2026-11-27');
    expect(nextStreak({ current: 0, longest: 0, lastDay: null }, d1)).toEqual({ current: 1, longest: 1, already: false });
    expect(nextStreak({ current: 2, longest: 5, lastDay: new Date(d1.getTime() - DAY) }, d1)).toEqual({ current: 3, longest: 5, already: false });
    expect(nextStreak({ current: 4, longest: 4, lastDay: new Date(d1.getTime() - 2 * DAY) }, d1)).toEqual({ current: 1, longest: 4, already: false });
    expect(nextStreak({ current: 4, longest: 4, lastDay: d1 }, d1).already).toBe(true);
    expect(streakReward(1)).toBe(2);
    expect(streakReward(7)).toBe(32);
  });

  it('creates unambiguous referral codes', () => {
    const c = referralCode();
    expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('computes MRR without trials', () => {
    expect(mrrOf([{ pricePaise: 120000, period: 'yearly', status: 'active' }, { pricePaise: 19900, period: 'monthly', status: 'active' }, { pricePaise: 19900, period: 'monthly', status: 'trialing' }])).toBe(29900);
  });
});
