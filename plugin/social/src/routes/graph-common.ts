import type { FastifyReply, FastifyRequest } from 'fastify';
import type { App } from '../context.ts';
import { isExpired } from '../engine/tokens.ts';
import { appOverBudget, appUsageHeader, bucHeader, bucOverBudget, record } from '../engine/usage.ts';
import { bearer, form, GE, GraphError, originalPath, qs } from '../lib/http.ts';
import { cursor, fbtraceId } from '../lib/ids.ts';
import { fbExpiryText, MIN } from '../lib/time.ts';
import type { Persona, Token, TokenKind } from '../types.ts';
import { originFor, stripGraphVersion, type Vhost } from '../vhost.ts';

export interface GraphAuth {
  token: Token;
  persona: Persona;
}

export function rawToken(req: FastifyRequest): string | null {
  return qs(req)['access_token'] ?? form(req)['access_token'] ?? bearer(req);
}

export function graphRoute(req: FastifyRequest): string {
  return stripGraphVersion(originalPath(req)).path;
}

export function graphVersion(req: FastifyRequest): string | null {
  return stripGraphVersion(originalPath(req)).version;
}

export function graphAuth(app: App, req: FastifyRequest, kinds: TokenKind[]): GraphAuth {
  const { store, scenarios } = app;
  const raw = rawToken(req);
  if (!raw) throw GE.missingToken();
  const t = store.token(raw);
  if (!t || !kinds.includes(t.kind)) throw GE.badToken();
  const persona = store.persona(t.personaId);
  if (!persona) throw GE.badToken();
  req.hx.personaId = persona.id;
  req.hx.token = t.token;
  req.hx.tokenKind = t.kind;
  const now = store.now();
  const ctx = { personaId: persona.id, token: t.token, route: graphRoute(req), vhost: req.hx.vh?.def.host ?? null };
  if (t.revoked) {
    if (t.revokedReason === 'deauthorized') throw GE.deauthorized(t.clientId);
    throw GE.revoked();
  }
  const expiredRule = scenarios.find('ig.token_expired', ctx);
  if (expiredRule) {
    scenarios.hit(expiredRule);
    req.hx.scenario = expiredRule.preset;
    throw GE.expired(fbExpiryText(Math.min(now, expiredRule.createdAt)), fbExpiryText(now));
  }
  const revokedRule = scenarios.find('ig.token_revoked', ctx);
  if (revokedRule) {
    scenarios.hit(revokedRule);
    req.hx.scenario = revokedRule.preset;
    throw GE.revoked();
  }
  if (isExpired(t, now)) throw GE.expired(fbExpiryText(t.expiresAt as number), fbExpiryText(now));
  return { token: t, persona };
}

export function applyThrottles(app: App, req: FastifyRequest, reply: FastifyReply, auth: GraphAuth, host: 'ig' | 'fb'): void {
  const { store, scenarios } = app;
  const now = store.now();
  const appKey = auth.token.clientId;
  const igUserId = auth.persona.igUserId;
  record(`app:${appKey}`, now);
  if (host === 'ig') record(`buc:${igUserId}`, now);
  reply.header('x-app-usage', appUsageHeader(appKey, now));
  if (host === 'ig') reply.header('x-business-use-case-usage', bucHeader(igUserId, now));
  reply.header('x-fb-trace-id', fbtraceId());
  const ctx = { personaId: auth.persona.id, token: auth.token.token, route: graphRoute(req), vhost: req.hx.vh?.def.host ?? null };
  const fail = (preset: string, err: GraphError): never => {
    req.hx.scenario = preset;
    throw err;
  };
  const appRule = scenarios.take('ig.app_rate_limit', ctx);
  if (appRule) {
    reply.header('x-app-usage', appUsageHeader(appKey, now, 100));
    fail(appRule.preset, GE.appLimit());
  }
  const userRule = scenarios.take('ig.user_rate_limit', ctx);
  if (userRule) fail(userRule.preset, GE.userLimit());
  const bucRule = scenarios.find('ig.buc_throttle', ctx);
  if (bucRule) {
    scenarios.hit(bucRule);
    const regain = bucRule.until ? Math.max(1, Math.ceil((bucRule.until - now) / MIN)) : Number(bucRule.params['minutes'] ?? 60);
    reply.header('x-business-use-case-usage', bucHeader(igUserId, now, { forcePct: 100, regainMinutes: regain }));
    fail(bucRule.preset, GE.bucLimit());
  }
  const pageRule = scenarios.take('fb.page_limit', ctx);
  if (pageRule) fail(pageRule.preset, GE.pageLimit());
  const customRule = scenarios.take('fb.custom_limit', ctx);
  if (customRule) fail(customRule.preset, GE.customLimit());
  if (appOverBudget(appKey, now)) {
    reply.header('x-app-usage', appUsageHeader(appKey, now, 100));
    throw GE.appLimit();
  }
  if (host === 'ig' && bucOverBudget(igUserId, now)) throw GE.bucLimit();
}

export function limitParam(raw: string | undefined, def: number, max: number): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n) || n <= 0) return def;
  return Math.min(max, Math.floor(n));
}

export interface PageResult<T> {
  items: T[];
  before: string | null;
  after: string | null;
  hasNext: boolean;
  hasPrev: boolean;
}

export function pageByCursor<T extends { id: string }>(list: T[], q: Record<string, string>, def: number, max: number): PageResult<T> {
  const limit = limitParam(q['limit'], def, max);
  const decode = (c: string | undefined) => {
    if (!c) return null;
    try {
      const s = Buffer.from(c, 'base64url').toString('utf8');
      return s.startsWith('c:') ? s.slice(2) : null;
    } catch {
      return null;
    }
  };
  const afterId = decode(q['after']);
  const beforeId = decode(q['before']);
  let start = 0;
  if (afterId) {
    const idx = list.findIndex((m) => m.id === afterId);
    start = idx >= 0 ? idx + 1 : list.length;
  } else if (beforeId) {
    const idx = list.findIndex((m) => m.id === beforeId);
    start = Math.max(0, (idx >= 0 ? idx : 0) - limit);
  }
  const items = list.slice(start, start + limit);
  const first = items[0];
  const last = items[items.length - 1];
  return {
    items,
    before: first ? cursor(first.id) : null,
    after: last ? cursor(last.id) : null,
    hasNext: start + limit < list.length,
    hasPrev: start > 0,
  };
}

export function pagingBlock(req: FastifyRequest, target: Vhost, pathNoVersion: string, page: PageResult<unknown>): Record<string, unknown> | undefined {
  if (!page.before && !page.after) return undefined;
  const origin = originFor(req.hx.vh, target);
  const version = graphVersion(req);
  const base = `${origin}${version ? `/${version}` : ''}${pathNoVersion}`;
  const q = qs(req);
  const build = (key: 'after' | 'before', value: string) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (k !== 'after' && k !== 'before') params.set(k, v);
    params.set(key, value);
    return `${base}?${params.toString()}`;
  };
  const out: Record<string, unknown> = { cursors: { before: page.before, after: page.after } };
  if (page.hasNext && page.after) out['next'] = build('after', page.after);
  if (page.hasPrev && page.before) out['previous'] = build('before', page.before);
  return out;
}
