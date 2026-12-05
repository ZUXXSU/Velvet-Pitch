import { config } from './config.ts';
import type { Store } from './store.ts';

interface ConsoleEvent {
  source: 'social';
  type: string;
  at: string;
  virtualAt: string;
  data: unknown;
}

const queue: ConsoleEvent[] = [];
let flushing = false;
let failures = 0;
let pausedUntil = 0;

async function flush(): Promise<void> {
  if (flushing || queue.length === 0 || !config.consoleUrl) return;
  if (Date.now() < pausedUntil) return;
  flushing = true;
  const batch = queue.splice(0, 50);
  try {
    const res = await fetch(config.consoleUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch.length === 1 ? batch[0] : { source: 'social', type: 'batch', events: batch }),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    failures = 0;
  } catch {
    failures += 1;
    pausedUntil = Date.now() + Math.min(60_000, 1000 * 2 ** Math.min(failures, 6));
  } finally {
    flushing = false;
  }
}

export function attachConsole(store: Store): void {
  if (!config.consoleUrl) return;
  store.on((event) => {
    queue.push({ source: 'social', type: event.type, at: new Date().toISOString(), virtualAt: new Date(store.now()).toISOString(), data: event.data });
    if (queue.length > 1000) queue.splice(0, queue.length - 1000);
    void flush();
  });
  setInterval(() => void flush(), 2000).unref();
}
