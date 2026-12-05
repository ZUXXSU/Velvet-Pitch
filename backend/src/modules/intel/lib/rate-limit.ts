export const META_THROTTLE_CODES: ReadonlySet<number> = new Set([4, 17, 32, 613, 80002]);

export interface UsageReading {

  maxPct: number;

  regainMinutes: number;
}

function pctOf(entry: Record<string, unknown>): number {
  const keys = ['call_count', 'total_cputime', 'total_time', 'acc_id_util_pct'];
  let max = 0;
  for (const k of keys) {
    const v = entry[k];
    if (typeof v === 'number' && Number.isFinite(v)) max = Math.max(max, v);
  }
  return max;
}

export function parseBusinessUseCaseUsage(header: string | null | undefined): UsageReading | null {
  if (!header) return null;
  try {
    const parsed = JSON.parse(header) as Record<string, unknown>;
    let maxPct = 0;
    let regainMinutes = 0;
    for (const value of Object.values(parsed)) {
      const entries = Array.isArray(value) ? value : [value];
      for (const e of entries) {
        if (!e || typeof e !== 'object') continue;
        const entry = e as Record<string, unknown>;
        maxPct = Math.max(maxPct, pctOf(entry));
        const regain = entry['estimated_time_to_regain_access'];
        if (typeof regain === 'number' && Number.isFinite(regain)) regainMinutes = Math.max(regainMinutes, regain);
      }
    }
    return { maxPct, regainMinutes };
  } catch {
    return null;
  }
}

export function parseAppUsage(header: string | null | undefined): UsageReading | null {
  if (!header) return null;
  try {
    const parsed = JSON.parse(header) as Record<string, unknown>;
    return { maxPct: pctOf(parsed), regainMinutes: 0 };
  } catch {
    return null;
  }
}

export function backoffMsFor(reading: UsageReading | null, throttled: boolean): number {
  if (throttled) return Math.max(5, reading?.regainMinutes ?? 0) * 60_000;
  if (!reading) return 0;
  if (reading.regainMinutes > 0) return reading.regainMinutes * 60_000;
  if (reading.maxPct >= 95) return 15 * 60_000;
  if (reading.maxPct >= 80) return 2 * 60_000;
  return 0;
}

export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
    now = Date.now(),
  ) {
    this.tokens = capacity;
    this.last = now;
  }

  private refill(now: number): void {
    const elapsed = Math.max(0, now - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
    this.last = now;
  }

  tryTake(n = 1, now = Date.now()): boolean {
    this.refill(now);
    if (this.tokens >= n) {
      this.tokens -= n;
      return true;
    }
    return false;
  }

  waitMs(n = 1, now = Date.now()): number {
    this.refill(now);
    if (this.tokens >= n) return 0;
    return Math.ceil(((n - this.tokens) / this.refillPerSec) * 1000);
  }
}

export class TokenBucketRegistry {
  private readonly buckets = new Map<string, TokenBucket>();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
    private readonly maxKeys = 10_000,
  ) {}

  get(key: string): TokenBucket {
    let b = this.buckets.get(key);
    if (!b) {
      if (this.buckets.size >= this.maxKeys) {
        const oldest = this.buckets.keys().next().value;
        if (oldest !== undefined) this.buckets.delete(oldest);
      }
      b = new TokenBucket(this.capacity, this.refillPerSec);
      this.buckets.set(key, b);
    }
    return b;
  }
}

export function expBackoffMs(attempt: number, baseMs = 1000, capMs = 60_000): number {
  const exp = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt));
  return Math.floor(Math.random() * exp);
}
