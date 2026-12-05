import { EventEmitter } from 'node:events';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { clock } from './clock.js';
import { redact, truncateBody } from './redact.js';
import { trimSlash } from './env.js';

export interface PluginEvent {
  id: number;
  ts: number;
  service: string;
  type: string;
  upstream?: string;
  method?: string;
  path?: string;
  status?: number;
  ms?: number;
  phone?: string;
  email?: string;
  token?: string;
  summary?: string;
  requestId?: string;
  reqBody?: unknown;
  resBody?: unknown;
  data?: unknown;
}

export type PluginEventInput = Omit<PluginEvent, 'id' | 'ts' | 'service'> & { ts?: number };

export class EventHub extends EventEmitter {
  private seq = 0;
  private readonly ingestUrl: string | undefined;

  constructor(
    readonly service: string,
    consoleUrl: string | undefined,
  ) {
    super();
    this.setMaxListeners(0);
    this.ingestUrl = consoleUrl ? `${trimSlash(consoleUrl)}/ingest` : undefined;
  }

  publish(input: PluginEventInput): PluginEvent {
    const event: PluginEvent = {
      ...input,
      id: ++this.seq,
      ts: input.ts ?? clock.now(),
      service: this.service,
      reqBody: truncateBody(redact(input.reqBody)),
      resBody: truncateBody(redact(input.resBody)),
      data: redact(input.data),
    };
    this.emit('event', event);
    this.forward(event);
    return event;
  }

  private forward(event: PluginEvent): void {
    if (!this.ingestUrl) return;
    fetch(this.ingestUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(1500),
    }).catch(() => undefined);
  }

  sse(req: FastifyRequest, reply: FastifyReply, filter?: (e: PluginEvent) => boolean): void {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'access-control-allow-origin': '*',
      'x-accel-buffering': 'no',
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ service: this.service, ts: clock.now() })}\n\n`);
    const onEvent = (e: PluginEvent) => {
      if (filter && !filter(e)) return;
      res.write(`id: ${e.id}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    };
    const heartbeat = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 15_000);
    this.on('event', onEvent);
    req.raw.on('close', () => {
      clearInterval(heartbeat);
      this.off('event', onEvent);
    });
  }
}
