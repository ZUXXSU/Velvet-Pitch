import { EventEmitter } from 'node:events';

export const bus = new EventEmitter();
bus.setMaxListeners(1000);

export type BusKind = 'request' | 'entity' | 'webhook' | 'clock' | 'scenario' | 'reset' | 'settings' | 'balance';

const KINDS: BusKind[] = ['request', 'entity', 'webhook', 'clock', 'scenario', 'reset', 'settings', 'balance'];

export function forwardToConsole(url: string | undefined, log: (msg: string) => void): void {
  if (!url) return;
  const queue: Array<{ kind: BusKind; at: string; data: unknown }> = [];
  let flushing = false;
  let failures = 0;
  const flush = async () => {
    if (flushing || queue.length === 0) return;
    flushing = true;
    const batch = queue.splice(0, 50);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ source: 'payments', events: batch }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      failures = 0;
    } catch (err) {
      failures++;
      if (failures === 1 || failures % 50 === 0) log(`console forward failed: ${(err as Error).message}`);
    } finally {
      flushing = false;
      if (queue.length > 0) setTimeout(() => void flush(), failures > 0 ? 2000 : 0);
    }
  };
  for (const kind of KINDS) {
    bus.on(kind, (data: unknown) => {
      queue.push({ kind, at: new Date().toISOString(), data: summarize(kind, data) });
      if (queue.length > 1000) queue.splice(0, queue.length - 1000);
      void flush();
    });
  }
}

function summarize(kind: BusKind, data: unknown): unknown {
  if (kind !== 'request' || !data || typeof data !== 'object') return data;
  const r = data as Record<string, unknown>;
  return {
    id: r.id,
    ts: r.ts,
    host: r.host,
    provider: r.provider,
    method: r.method,
    path: r.path,
    status: r.status,
    latencyMs: r.latencyMs,
    scenario: r.scenario,
  };
}
