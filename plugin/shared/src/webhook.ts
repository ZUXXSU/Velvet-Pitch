import { sleep } from './clock.js';
import type { EventHub } from './events.js';

export interface WebhookRequest {
  url: string;
  body: unknown;
  headers?: Record<string, string>;
  attempts?: number;
  label: string;
  rawBody?: string;
}

export interface WebhookResult {
  ok: boolean;
  status?: number;
  attempts: number;
  error?: string;
}

export async function deliverWebhook(hub: EventHub, req: WebhookRequest): Promise<WebhookResult> {
  const raw = req.rawBody ?? JSON.stringify(req.body);
  const max = Math.max(1, req.attempts ?? 3);
  let last: WebhookResult = { ok: false, attempts: 0 };
  for (let i = 1; i <= max; i++) {
    const started = performance.now();
    try {
      const res = await fetch(req.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': `velvet-plugin/${hub.service}`, ...(req.headers ?? {}) },
        body: raw,
        signal: AbortSignal.timeout(5000),
      });
      const text = await res.text().catch(() => '');
      last = { ok: res.ok, status: res.status, attempts: i };
      hub.publish({
        type: 'webhook',
        summary: `${req.label} → ${res.status}`,
        method: 'POST',
        path: req.url,
        status: res.status,
        ms: Math.round(performance.now() - started),
        reqBody: req.body,
        resBody: text.slice(0, 2000),
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) return last;
    } catch (err) {
      last = { ok: false, attempts: i, error: (err as Error).message };
      hub.publish({ type: 'webhook', summary: `${req.label} failed: ${(err as Error).message}`, method: 'POST', path: req.url, reqBody: req.body });
    }
    if (i < max) await sleep(500 * 2 ** (i - 1));
  }
  return last;
}
