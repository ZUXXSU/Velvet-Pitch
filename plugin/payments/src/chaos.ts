import { bus } from './events.js';
import type { Store } from './store.js';
import { rid } from './util.js';

export interface ChaosEntry {
  id: string;
  ruleId: string;
  target?: string;
  params: Record<string, unknown>;
  remaining: number | null;
  createdAt: string;
}

export interface ChaosInput {
  id: string;
  target?: string;
  params?: Record<string, unknown>;
  times?: number;
}

export interface ChaosDecision {
  delayMs: number;
  fail?: { status: number; message: string; code: string };
}

export const CHAOS_DEFS = [
  { id: 'unavailable', description: 'Every provider API answers 503', params: {} },
  { id: 'latency_ms', description: 'Delay every provider API response', params: { ms: 'delay in milliseconds' } },
  { id: 'rate_limited', description: 'Every provider API answers 429', params: {} },
  { id: 'auth_invalid', description: 'Every provider API rejects the credentials with 401', params: {} },
];

const API_PREFIXES = ['/v1/', '/pg/', '/payout/', '/verification/', '/cac/'];

export function isApiPath(path: string): boolean {
  if (path === '/v1/checkout.js' || path.startsWith('/v1/checkout/')) return false;
  return API_PREFIXES.some((p) => path.startsWith(p));
}

export class Chaos {
  constructor(private readonly store: Store) {}

  list(): ChaosEntry[] {
    return this.store.kvGet<ChaosEntry[]>('chaos') ?? [];
  }

  private save(list: ChaosEntry[]): void {
    this.store.kvSet('chaos', list);
    bus.emit('scenario', { chaos: list.length });
  }

  set(input: ChaosInput): ChaosEntry {
    if (!CHAOS_DEFS.some((d) => d.id === input.id)) throw new Error(`unknown scenario "${input.id}"`);
    const times = input.times !== undefined && Number.isFinite(Number(input.times)) && Number(input.times) > 0 ? Math.floor(Number(input.times)) : null;
    const entry: ChaosEntry = {
      id: input.id,
      ruleId: rid('chs', 10),
      target: input.target || undefined,
      params: input.params ?? {},
      remaining: times,
      createdAt: new Date().toISOString(),
    };
    this.save([...this.list().filter((e) => !(e.id === entry.id && e.target === entry.target)), entry]);
    return entry;
  }

  clear(id?: string, target?: string): number {
    const list = this.list();
    const next = list.filter((e) => !((!id || e.id === id) && (!target || e.target === target)));
    this.save(next);
    return list.length - next.length;
  }

  next(path: string): ChaosDecision {
    const decision: ChaosDecision = { delayMs: 0 };
    const list = this.list();
    if (list.length === 0) return decision;
    let changed = false;
    const kept: ChaosEntry[] = [];
    for (const e of list) {
      const hit = (e.remaining === null || e.remaining > 0) && (!e.target || path.includes(e.target));
      if (!hit) {
        kept.push(e);
        continue;
      }
      if (e.id === 'latency_ms') decision.delayMs += Math.max(0, Number(e.params.ms ?? 3000) || 0);
      else if (!decision.fail) {
        if (e.id === 'unavailable') decision.fail = { status: 503, message: 'The service is temporarily unavailable. Please try again shortly.', code: 'service_unavailable' };
        else if (e.id === 'rate_limited') decision.fail = { status: 429, message: 'Too many requests. Please retry after some time.', code: 'rate_limit_error' };
        else if (e.id === 'auth_invalid') decision.fail = { status: 401, message: 'Authentication failed. The credentials are invalid.', code: 'authentication_failed' };
      }
      if (e.remaining !== null) {
        changed = true;
        if (e.remaining > 1) kept.push({ ...e, remaining: e.remaining - 1 });
      } else kept.push(e);
    }
    if (changed) this.save(kept);
    return decision;
  }
}
