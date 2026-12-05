import { config } from '../config.ts';
import { HOUR, MIN } from '../lib/time.ts';

const windows = new Map<string, number[]>();

function prune(key: string, now: number): number[] {
  const list = windows.get(key) ?? [];
  let i = 0;
  while (i < list.length && (list[i] as number) <= now - HOUR) i++;
  if (i > 0) list.splice(0, i);
  windows.set(key, list);
  return list;
}

export function record(key: string, now: number): number {
  const list = prune(key, now);
  list.push(now);
  return list.length;
}

export function count(key: string, now: number): number {
  return prune(key, now).length;
}

export function oldest(key: string, now: number): number | null {
  const list = prune(key, now);
  return list.length > 0 ? (list[0] as number) : null;
}

export function resetUsage(): void {
  windows.clear();
}

export interface UsageSnapshot {
  appPct: number;
  bucPct: number | null;
  regainMinutes: number;
}

function pct(n: number, budget: number): number {
  return Math.min(100, Math.round((n / Math.max(1, budget)) * 100));
}

export function appUsageHeader(appKey: string, now: number, forcePct?: number): string {
  const n = count(`app:${appKey}`, now);
  const p = forcePct ?? pct(n, config.appCallsPerHour);
  return JSON.stringify({ call_count: p, total_time: Math.max(0, Math.round(p * 0.6)), total_cputime: Math.max(0, Math.round(p * 0.4)) });
}

export function bucHeader(igUserId: string, now: number, opts: { forcePct?: number; regainMinutes?: number } = {}): string {
  const key = `buc:${igUserId}`;
  const n = count(key, now);
  const p = opts.forcePct ?? pct(n, config.bucCallsPerHour);
  let regain = opts.regainMinutes ?? 0;
  if (opts.regainMinutes === undefined && p >= 100) {
    const first = oldest(key, now);
    regain = first === null ? 0 : Math.max(1, Math.ceil((first + HOUR - now) / MIN));
  }
  return JSON.stringify({
    [igUserId]: [
      {
        type: 'instagram',
        call_count: p,
        total_cputime: Math.max(0, Math.round(p * 0.35)),
        total_time: Math.max(0, Math.round(p * 0.55)),
        estimated_time_to_regain_access: regain,
      },
    ],
  });
}

export function appOverBudget(appKey: string, now: number): boolean {
  return count(`app:${appKey}`, now) > config.appCallsPerHour;
}

export function bucOverBudget(igUserId: string, now: number): boolean {
  return count(`buc:${igUserId}`, now) > config.bucCallsPerHour;
}
