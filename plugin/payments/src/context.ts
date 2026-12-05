import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Chaos } from './chaos.js';
import type { Clock, Jobs } from './clock.js';
import type { Config } from './config.js';
import type { Scenarios } from './scenarios.js';
import type { SettingsService } from './settings.js';
import type { Store } from './store.js';
import { cfJson, hexString, obj, pub, stableHash, toJson, type Json } from './util.js';
import type { Webhooks } from './webhooks.js';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
    credential?: string;
    scenario?: string;
    providerLabel?: string;
    hostGroup?: string;
    startedAt?: number;
    responseText?: string;
  }
}

export type TransitionFn = (id: string, body: Json) => unknown;

export class Transitions {
  private map = new Map<string, Map<string, TransitionFn>>();

  register(type: string, name: string, fn: TransitionFn): void {
    let m = this.map.get(type);
    if (!m) {
      m = new Map();
      this.map.set(type, m);
    }
    m.set(name, fn);
  }

  list(type: string): string[] {
    return [...(this.map.get(type)?.keys() ?? [])];
  }

  all(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [t, m] of this.map) out[t] = [...m.keys()];
    return out;
  }

  async run(type: string, id: string, name: string, body: Json): Promise<unknown> {
    const fn = this.map.get(type)?.get(name);
    if (!fn) throw new HttpError(400, `transition ${name} is not available for ${type}`);
    return fn(id, body);
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Ctx {
  cfg: Config;
  store: Store;
  clock: Clock;
  jobs: Jobs;
  webhooks: Webhooks;
  scenarios: Scenarios;
  chaos: Chaos;
  settings: SettingsService;
  transitions: Transitions;
  log: (msg: string, err?: unknown) => void;
}

export function body(req: FastifyRequest): Json {
  return obj(req.body);
}

export function query(req: FastifyRequest): Record<string, string> {
  const q = obj(req.query);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null) out[k] = Array.isArray(v) ? String(v[0]) : String(v);
  return out;
}

export function params(req: FastifyRequest): Record<string, string> {
  return req.params as Record<string, string>;
}

export function header(req: FastifyRequest, name: string): string | undefined {
  const v = req.headers[name.toLowerCase()];
  if (Array.isArray(v)) return v[0];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

export function origin(ctx: Ctx, req: FastifyRequest): string {
  if (ctx.cfg.publicBase) return ctx.cfg.publicBase;
  return requestOrigin(req);
}

export function requestOrigin(req: FastifyRequest): string {
  const proto = header(req, 'x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = header(req, 'x-forwarded-host')?.split(',')[0]?.trim() || header(req, 'host') || 'localhost';
  return `${proto}://${host}`;
}

export function sendRzp(reply: FastifyReply, status: number, payload: unknown): FastifyReply {
  const text = toJson(pub(payload));
  reply.request.responseText = text;
  return reply.code(status).type('application/json; charset=utf-8').send(text);
}

export function sendCf(reply: FastifyReply, status: number, payload: unknown): FastifyReply {
  const text = cfJson(pub(payload));
  reply.request.responseText = text;
  const rid = header(reply.request, 'x-request-id');
  if (rid) reply.header('x-request-id', rid);
  return reply.code(status).type('application/json').send(text);
}

export interface RzpErrorOpts {
  code?: string;
  field?: string;
  reason?: string;
  source?: string;
  step?: string;
  metadata?: Json;
}

export function rzpError(reply: FastifyReply, status: number, description: string, o: RzpErrorOpts = {}): FastifyReply {
  const error: Json = {
    code: o.code ?? (status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST_ERROR'),
    description,
    source: o.source ?? (o.field ? 'business' : 'NA'),
    step: o.step ?? (o.field ? 'payment_initiation' : 'NA'),
    reason: o.reason ?? (o.field ? 'input_validation_failed' : 'NA'),
    metadata: o.metadata ?? {},
  };
  if (o.field) error.field = o.field;
  return sendRzp(reply, status, { error });
}

export function rzpNotFound(reply: FastifyReply): FastifyReply {
  return rzpError(reply, 400, 'The id provided does not exist', { reason: 'input_validation_failed', source: 'business', step: 'payment_initiation' });
}

export function cfError(reply: FastifyReply, status: number, message: string, code: string, type = 'invalid_request_error'): FastifyReply {
  return sendCf(reply, status, { message, code, type });
}

export function cfLegacy(reply: FastifyReply, status: number, subCode: string, message: string, data?: Json): FastifyReply {
  const payload: Json = { status: status >= 200 && status < 300 ? 'SUCCESS' : 'ERROR', subCode, message };
  if (data !== undefined) payload.data = data;
  return sendCf(reply, status, payload);
}

export function basicCredentials(req: FastifyRequest): { user: string; pass: string } | undefined {
  const h = header(req, 'authorization');
  if (!h || !/^basic\s+/i.test(h)) return undefined;
  try {
    const decoded = Buffer.from(h.replace(/^basic\s+/i, ''), 'base64').toString('utf8');
    const i = decoded.indexOf(':');
    if (i < 0) return { user: decoded, pass: '' };
    return { user: decoded.slice(0, i), pass: decoded.slice(i + 1) };
  } catch {
    return undefined;
  }
}

export type RazorpayKeyKind = 'pg' | 'x' | 'any';

export function razorpayAuth(ctx: Ctx, req: FastifyRequest, reply: FastifyReply, kind: RazorpayKeyKind): boolean {
  const creds = basicCredentials(req);
  if (!creds || !creds.user) {
    rzpError(reply, 401, 'Please provide your api key for authentication purposes.', { code: 'BAD_REQUEST_ERROR' });
    return false;
  }
  req.credential = creds.user;
  if (!ctx.settings.get().strictAuth) return true;
  const c = ctx.cfg.credentials;
  const pg = creds.user === c.razorpay.keyId && creds.pass === c.razorpay.keySecret;
  const x = creds.user === c.razorpayx.keyId && creds.pass === c.razorpayx.keySecret;
  const ok = kind === 'pg' ? pg : kind === 'x' ? x : pg || x;
  if (!ok) {
    rzpError(reply, 401, 'Authentication failed', { code: 'BAD_REQUEST_ERROR' });
    return false;
  }
  return true;
}

export function razorpaySecretForKey(ctx: Ctx, keyId: string | undefined): string | undefined {
  const c = ctx.cfg.credentials;
  if (keyId === c.razorpay.keyId) return c.razorpay.keySecret;
  if (keyId === c.razorpayx.keyId) return c.razorpayx.keySecret;
  if (!ctx.settings.get().strictAuth && keyId) return c.razorpay.keySecret;
  return undefined;
}

export function cashfreeHeaderAuth(
  ctx: Ctx,
  req: FastifyRequest,
  reply: FastifyReply,
  pairs: Array<{ id: string; secret: string }>,
  failure: { status: number; message: string; code: string; type: string },
): boolean {
  const id = header(req, 'x-client-id');
  const secret = header(req, 'x-client-secret');
  if (!id || !secret) {
    cfError(reply, failure.status, failure.message, failure.code, failure.type);
    return false;
  }
  req.credential = id;
  if (!ctx.settings.get().strictAuth) return true;
  if (!pairs.some((p) => p.id === id && p.secret === secret)) {
    cfError(reply, failure.status, failure.message, failure.code, failure.type);
    return false;
  }
  return true;
}

export interface IdemRecord {
  hash: string;
  status: number;
  response: unknown;
  entityType?: string;
  entityId?: string;
  at: number;
}

export function idemLookup(ctx: Ctx, scope: string, key: string): IdemRecord | undefined {
  return ctx.store.kvGet<IdemRecord>(`idem.${scope}.${key}`);
}

export function idemSave(ctx: Ctx, scope: string, key: string, payload: unknown, rec: Omit<IdemRecord, 'hash' | 'at'>): void {
  ctx.store.kvSet(`idem.${scope}.${key}`, { ...rec, hash: stableHash(payload), at: ctx.clock.now() });
}

export function idemMatches(rec: IdemRecord, payload: unknown): boolean {
  return rec.hash === stableHash(payload);
}

export function newToken(): string {
  return `${hexString(32)}.${hexString(48)}`;
}

export function pageOf<T>(items: T[], q: Record<string, string>, maxCount = 100): T[] {
  const count = Math.min(Math.max(Number(q.count ?? 10) || 10, 1), maxCount);
  const skip = Math.max(Number(q.skip ?? 0) || 0, 0);
  return items.slice(skip, skip + count);
}

export function collection(items: unknown[]): Json {
  return { entity: 'collection', count: items.length, items };
}
