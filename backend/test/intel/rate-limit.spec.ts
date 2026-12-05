import { describe, expect, it } from 'vitest';
import { backoffMsFor, parseAppUsage, parseBusinessUseCaseUsage, TokenBucket } from '../../src/modules/intel/lib/rate-limit.js';

describe('usage headers', () => {
  it('parses X-Business-Use-Case-Usage', () => {
    const header = JSON.stringify({
      '1784': [{ type: 'instagram', call_count: 85, total_cputime: 20, total_time: 30, estimated_time_to_regain_access: 0 }],
      '99': [{ type: 'instagram', call_count: 10, total_cputime: 5, total_time: 5, estimated_time_to_regain_access: 7 }],
    });
    expect(parseBusinessUseCaseUsage(header)).toEqual({ maxPct: 85, regainMinutes: 7 });
  });

  it('parses X-App-Usage and tolerates garbage', () => {
    expect(parseAppUsage('{"call_count":28,"total_time":25,"total_cputime":40}')).toEqual({ maxPct: 40, regainMinutes: 0 });
    expect(parseAppUsage('nope')).toBeNull();
    expect(parseBusinessUseCaseUsage(undefined)).toBeNull();
  });

  it('computes backoff', () => {
    expect(backoffMsFor({ maxPct: 10, regainMinutes: 0 }, false)).toBe(0);
    expect(backoffMsFor({ maxPct: 85, regainMinutes: 0 }, false)).toBe(2 * 60_000);
    expect(backoffMsFor({ maxPct: 99, regainMinutes: 0 }, false)).toBe(15 * 60_000);
    expect(backoffMsFor({ maxPct: 100, regainMinutes: 12 }, true)).toBe(12 * 60_000);
    expect(backoffMsFor(null, true)).toBe(5 * 60_000);
  });
});

describe('TokenBucket', () => {
  it('limits and refills', () => {
    const b = new TokenBucket(2, 1, 0);
    expect(b.tryTake(1, 0)).toBe(true);
    expect(b.tryTake(1, 0)).toBe(true);
    expect(b.tryTake(1, 0)).toBe(false);
    expect(b.waitMs(1, 0)).toBe(1000);
    expect(b.tryTake(1, 1000)).toBe(true);
  });
});
