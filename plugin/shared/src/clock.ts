export interface ClockState {
  offsetMs: number;
  frozenAt: number | null;
  now: number;
  iso: string;
}

export class VirtualClock {
  private offsetMs = 0;
  private frozenAt: number | null = null;

  now(): number {
    return this.frozenAt ?? Date.now() + this.offsetMs;
  }

  date(): Date {
    return new Date(this.now());
  }

  iso(): string {
    return this.date().toISOString();
  }

  unix(): number {
    return Math.floor(this.now() / 1000);
  }

  advance(ms: number): ClockState {
    if (this.frozenAt !== null) this.frozenAt += ms;
    else this.offsetMs += ms;
    return this.state();
  }

  set(at: number | string): ClockState {
    const target = typeof at === 'number' ? at : Date.parse(at);
    if (!Number.isFinite(target)) throw new Error('invalid clock target');
    if (this.frozenAt !== null) this.frozenAt = target;
    else this.offsetMs = target - Date.now();
    return this.state();
  }

  freeze(at?: number | string): ClockState {
    const target = at === undefined ? this.now() : typeof at === 'number' ? at : Date.parse(at);
    if (!Number.isFinite(target)) throw new Error('invalid clock target');
    this.frozenAt = target;
    return this.state();
  }

  unfreeze(): ClockState {
    if (this.frozenAt !== null) {
      this.offsetMs = this.frozenAt - Date.now();
      this.frozenAt = null;
    }
    return this.state();
  }

  reset(): ClockState {
    this.offsetMs = 0;
    this.frozenAt = null;
    return this.state();
  }

  state(): ClockState {
    const now = this.now();
    return { offsetMs: this.offsetMs, frozenAt: this.frozenAt, now, iso: new Date(now).toISOString() };
  }

  restore(s: Partial<ClockState> | undefined): void {
    if (!s) return;
    this.offsetMs = typeof s.offsetMs === 'number' ? s.offsetMs : 0;
    this.frozenAt = typeof s.frozenAt === 'number' ? s.frozenAt : null;
  }
}

export const clock = new VirtualClock();

export function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export function parseDuration(input: unknown, fallbackMs = 0, maxMs = 30_000): number {
  if (input === undefined || input === null || input === '') return fallbackMs;
  const s = String(input).trim().toLowerCase();
  const m = /^(\d+(?:\.\d+)?)(ms|s|m)?$/.exec(s);
  if (!m) return fallbackMs;
  const n = Number(m[1]);
  const unit = m[2] ?? 's';
  const ms = unit === 'ms' ? n : unit === 'm' ? n * 60_000 : n * 1000;
  return Math.max(0, Math.min(maxMs, Math.round(ms)));
}
