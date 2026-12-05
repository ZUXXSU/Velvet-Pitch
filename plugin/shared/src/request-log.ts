import type { FastifyInstance, FastifyRequest } from 'fastify';
import { clock } from './clock.js';
import type { EventHub } from './events.js';
import { RingBuffer } from './ring.js';
import { redact, truncateBody } from './redact.js';

export interface RequestLogEntry {
  id: string;
  ts: number;
  method: string;
  url: string;
  path: string;
  upstream?: string;
  host?: string;
  status: number;
  ms: number;
  requestId?: string;
  headers: Record<string, unknown>;
  reqBody?: unknown;
  resBody?: unknown;
}

export interface RequestLogOptions {
  capacity?: number;
  skip?: (path: string) => boolean;
  describe?: (req: FastifyRequest, status: number) => { phone?: string; email?: string; token?: string; summary?: string } | undefined;
}

const DEFAULT_SKIP = (path: string) =>
  path.startsWith('/__admin') || path === '/favicon.ico' || path.startsWith('/assets/') || path === '/' || path.startsWith('/ui/');

export class RequestLog {
  private readonly buffer: RingBuffer<RequestLogEntry>;

  constructor(capacity = 2000) {
    this.buffer = new RingBuffer(capacity);
  }

  install(app: FastifyInstance, hub: EventHub, opts: RequestLogOptions = {}): void {
    const skip = opts.skip ?? DEFAULT_SKIP;
    app.addHook('onRequest', async (req) => {
      req.startedAt = performance.now();
    });
    app.addHook('onSend', async (req, _reply, payload) => {
      req.responsePayload = payload;
      return payload;
    });
    app.addHook('onResponse', async (req, reply) => {
      const path = req.url.split('?')[0] ?? req.url;
      if (skip(path)) return;
      const ms = Math.round(performance.now() - (req.startedAt ?? performance.now()));
      const resBody = parseMaybeJson(req.responsePayload);
      const reqBody = req.body ?? (req.rawBody ? parseMaybeJson(req.rawBody) : undefined);
      const entry: RequestLogEntry = {
        id: String(req.id),
        ts: clock.now(),
        method: req.method,
        url: req.url,
        path,
        upstream: req.upstream,
        host: req.headers.host,
        status: reply.statusCode,
        ms,
        requestId: headerStr(req.headers['x-request-id']),
        headers: redact({ ...req.headers }) as Record<string, unknown>,
        reqBody: truncateBody(redact(reqBody)),
        resBody: truncateBody(redact(resBody)),
      };
      this.buffer.push(entry);
      const extra = opts.describe?.(req, reply.statusCode) ?? {};
      hub.publish({
        type: 'request',
        upstream: entry.upstream,
        method: entry.method,
        path: entry.path,
        status: entry.status,
        ms: entry.ms,
        requestId: entry.requestId,
        reqBody,
        resBody,
        ...extra,
      });
    });
  }

  list(limit = 200, filter?: (e: RequestLogEntry) => boolean): RequestLogEntry[] {
    const items = filter ? this.buffer.filter(filter) : this.buffer.all();
    return items.slice(-limit).reverse();
  }

  clear(): void {
    this.buffer.clear();
  }
}

function parseMaybeJson(v: unknown): unknown {
  if (typeof v !== 'string') return Buffer.isBuffer(v) ? `[${v.length} bytes]` : v === undefined || v === null ? undefined : typeof v === 'object' ? '[stream]' : v;
  const t = v.trim();
  if (t.startsWith('<')) return `[html ${t.length} chars]`;
  if (!t.startsWith('{') && !t.startsWith('[')) return t;
  try {
    return JSON.parse(t) as unknown;
  } catch {
    return t;
  }
}

function headerStr(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
