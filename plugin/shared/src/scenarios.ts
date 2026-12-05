import { clock, sleep } from './clock.js';

export interface ScenarioDef {
  id: string;
  description: string;
  params?: Record<string, string>;
}

export interface ActiveScenario {
  id: string;
  target?: string;
  params: Record<string, unknown>;
  remaining?: number;
  createdAt: number;
}

export interface ScenarioInput {
  id: string;
  target?: string | null;
  params?: Record<string, unknown>;
  times?: number | null;
}

export const COMMON_SCENARIOS: ScenarioDef[] = [
  { id: 'latency_ms', description: 'Delay every matching response', params: { ms: 'delay in milliseconds' } },
  { id: 'auth_invalid', description: 'Reject credentials with the provider-specific 401 shape' },
  { id: 'rate_limited', description: 'Respond 429 with the provider-specific rate-limit shape', params: { retryAfter: 'seconds for Retry-After' } },
  { id: 'unavailable', description: 'Respond 503 as if the provider were down' },
];

export class ScenarioRegistry {
  private readonly defs = new Map<string, ScenarioDef>();
  private active: ActiveScenario[] = [];

  constructor(defs: ScenarioDef[]) {
    for (const d of [...COMMON_SCENARIOS, ...defs]) this.defs.set(d.id, d);
  }

  definitions(): ScenarioDef[] {
    return [...this.defs.values()];
  }

  list(): ActiveScenario[] {
    return [...this.active];
  }

  set(input: ScenarioInput): ActiveScenario {
    if (!this.defs.has(input.id)) throw Object.assign(new Error(`unknown scenario "${input.id}"`), { statusCode: 400 });
    const target = normalizeTarget(input.target);
    this.active = this.active.filter((a) => !(a.id === input.id && a.target === target));
    const entry: ActiveScenario = {
      id: input.id,
      target,
      params: input.params ?? {},
      remaining: typeof input.times === 'number' && input.times > 0 ? Math.floor(input.times) : undefined,
      createdAt: clock.now(),
    };
    this.active.push(entry);
    return entry;
  }

  clear(id?: string, target?: string | null): number {
    const before = this.active.length;
    const t = normalizeTarget(target);
    this.active = this.active.filter((a) => {
      if (id && a.id !== id) return true;
      if (target !== undefined && target !== null && a.target !== t) return true;
      return false;
    });
    return before - this.active.length;
  }

  find(id: string, target?: string | null): ActiveScenario | undefined {
    const t = normalizeTarget(target);
    return (t ? this.active.find((a) => a.id === id && a.target === t) : undefined) ?? this.active.find((a) => a.id === id && a.target === undefined);
  }

  has(id: string, target?: string | null): boolean {
    return this.find(id, target) !== undefined;
  }

  take(id: string, ...targets: (string | null | undefined)[]): ActiveScenario | undefined {
    const list = targets.length ? targets : [undefined];
    let hit: ActiveScenario | undefined;
    for (const t of list) {
      hit = this.find(id, t);
      if (hit) break;
    }
    if (!hit) return undefined;
    if (hit.remaining !== undefined) {
      hit.remaining -= 1;
      if (hit.remaining <= 0) this.active = this.active.filter((a) => a !== hit);
    }
    return hit;
  }

  async applyLatency(...targets: (string | null | undefined)[]): Promise<void> {
    for (const t of targets.length ? targets : [undefined]) {
      const s = this.find('latency_ms', t);
      if (s) {
        await sleep(Number(s.params.ms ?? 1500));
        return;
      }
    }
  }

  reset(): void {
    this.active = [];
  }

  snapshot(): ActiveScenario[] {
    return this.list();
  }

  restore(items: unknown): void {
    this.active = Array.isArray(items) ? (items as ActiveScenario[]).filter((a) => a && typeof a.id === 'string' && this.defs.has(a.id)) : [];
  }
}

function normalizeTarget(target: string | null | undefined): string | undefined {
  if (target === undefined || target === null) return undefined;
  const t = String(target).trim();
  return t ? t : undefined;
}
