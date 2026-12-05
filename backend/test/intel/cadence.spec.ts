import { describe, expect, it } from 'vitest';
import { jitterFor, nextPollAt, trackUntil } from '../../src/modules/intel/lib/cadence.js';

const H = 3_600_000;
const D = 24 * H;
const anchor = new Date('2026-11-01T00:00:00Z');
const at = (ms: number) => new Date(anchor.getTime() + ms);

describe('nextPollAt', () => {
  it('polls every 2-3h in the first 48h', () => {
    const now = at(5 * H);
    const next = nextPollAt({ anchor, now, jitter: 0 })!;
    expect(next.getTime() - now.getTime()).toBe(2 * H);
    const late = nextPollAt({ anchor, now, jitter: 0.99 })!;
    expect(late.getTime() - now.getTime()).toBeLessThan(3 * H);
  });

  it('polls every 6h until day 7', () => {
    const now = at(3 * D);
    expect(nextPollAt({ anchor, now })!.getTime() - now.getTime()).toBe(6 * H);
  });

  it('polls every 12h then 24h until day 30', () => {
    expect(nextPollAt({ anchor, now: at(10 * D) })!.getTime() - at(10 * D).getTime()).toBe(12 * H);
    expect(nextPollAt({ anchor, now: at(20 * D) })!.getTime() - at(20 * D).getTime()).toBe(24 * H);
  });

  it('snaps to closing snapshots at day 30 and 31 then stops', () => {
    expect(nextPollAt({ anchor, now: at(29.5 * D) })!.getTime()).toBe(at(30 * D).getTime());
    expect(nextPollAt({ anchor, now: at(30 * D) })!.getTime()).toBe(at(31 * D).getTime());
    expect(nextPollAt({ anchor, now: at(31 * D) })).toBeNull();
  });

  it('track window ends after day 31', () => {
    expect(trackUntil(anchor).getTime()).toBeGreaterThan(at(31 * D).getTime());
  });

  it('jitter is stable and bounded', () => {
    const j = jitterFor('abc');
    expect(j).toBe(jitterFor('abc'));
    expect(j).toBeGreaterThanOrEqual(0);
    expect(j).toBeLessThan(1);
  });
});
