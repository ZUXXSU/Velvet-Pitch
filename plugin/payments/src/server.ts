import { existsSync, readFileSync } from 'node:fs';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { registerAdmin } from './admin.js';
import { registerCheckout } from './checkout.js';
import { Chaos, isApiPath } from './chaos.js';
import { Clock, Jobs } from './clock.js';
import { loadConfig, type Config } from './config.js';
import { cfError, cfLegacy, header, rzpError, Transitions, type Ctx } from './context.js';
import { forwardToConsole } from './events.js';
import { registerAutoCollect } from './providers/cashfree-autocollect.js';
import { registerCashfreePayouts } from './providers/cashfree-payouts.js';
import { registerCashfreePg } from './providers/cashfree-pg.js';
import { registerVrs } from './providers/cashfree-vrs.js';
import { registerRazorpay } from './providers/razorpay.js';
import { registerRazorpayx } from './providers/razorpayx.js';
import { registerAppStores } from './providers/app-stores.js';
import { Scenarios } from './scenarios.js';
import { SettingsService } from './settings.js';
import { createSqlitePersistence, Store, type RequestLog } from './store.js';
import { initRandom, rid, type Json } from './util.js';
import { Webhooks } from './webhooks.js';

const GROUP_PREFIXES: Record<string, string[]> = {
  razorpay: ['/v1/', '/_checkout/'],
  razorpay_checkout: ['/v1/checkout.js', '/v1/checkout/', '/_checkout/'],
  cashfree: ['/pg/', '/payout/', '/verification/', '/_checkout/'],
  cashfree_payout_legacy: ['/payout/'],
  cashfree_autocollect: ['/cac/'],
  cashfree_sdk: ['/js/', '/_checkout/'],
  apple: ['/inApps/', '/_apple/'],
  google_play: ['/androidpublisher/', '/token', '/_google/'],
};

const BODY_LOG_MAX = 20_000;

type Envelope = 'razorpay' | 'cashfree' | 'legacy' | 'plain';

function providerFor(path: string): string {
  if (path.startsWith('/v1/contacts') || path.startsWith('/v1/fund_accounts') || path.startsWith('/v1/payouts')) return 'razorpayx';
  if (path === '/v1/checkout.js' || path.startsWith('/v1/checkout/') || path.startsWith('/_checkout/razorpay')) return 'razorpay_checkout';
  if (path.startsWith('/v1/')) return 'razorpay';
  if (path.startsWith('/pg/')) return 'cashfree';
  if (path.startsWith('/payout/')) return 'cashfree_payouts';
  if (path.startsWith('/verification/') || path.startsWith('/_checkout/digilocker')) return 'cashfree_verification';
  if (path.startsWith('/cac/')) return 'cashfree_autocollect';
  if (path.startsWith('/js/') || path.startsWith('/_checkout/cashfree')) return 'cashfree_checkout';
  if (path.startsWith('/inApps/') || path.startsWith('/_apple/')) return 'apple_iap';
  if (path.startsWith('/androidpublisher/') || path === '/token' || path.startsWith('/_google/')) return 'google_play';
  if (path.startsWith('/_checkout/')) return 'checkout';
  return 'other';
}

function envelopeFor(path: string): Envelope {
  if (path.startsWith('/v1/')) return 'razorpay';
  if (path.startsWith('/cac/') || path.startsWith('/payout/v1')) return 'legacy';
  if (path.startsWith('/pg/') || path.startsWith('/payout/') || path.startsWith('/verification/')) return 'cashfree';
  return 'plain';
}

function hostOf(req: FastifyRequest): string {
  const raw = header(req, 'x-forwarded-host')?.split(',')[0]?.trim() || header(req, 'host') || '';
  return raw.replace(/:\d+$/, '').toLowerCase();
}

function pathOf(url: string): string {
  const i = url.indexOf('?');
  return i < 0 ? url : url.slice(0, i);
}

function assign(target: Record<string, unknown>, path: string[], value: string): void {
  let cur: Record<string, unknown> | unknown[] = target;
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    const last = i === path.length - 1;
    const nextIsArray = !last && path[i + 1] === '';
    if (Array.isArray(cur)) {
      if (last) {
        cur.push(value);
        return;
      }
      const n: Record<string, unknown> | unknown[] = nextIsArray ? [] : {};
      cur.push(n);
      cur = n;
      continue;
    }
    if (last) {
      cur[key] = value;
      return;
    }
    const existing = cur[key];
    if (existing === undefined || existing === null || typeof existing !== 'object') cur[key] = nextIsArray ? [] : {};
    cur = cur[key] as Record<string, unknown> | unknown[];
  }
}

export function formToObject(s: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of new URLSearchParams(s)) {
    const m = /^([^[]+)((?:\[[^\]]*\])*)$/.exec(k);
    const path = m ? [m[1], ...[...m[2].matchAll(/\[([^\]]*)\]/g)].map((x) => x[1])] : [k];
    assign(out, path, v);
  }
  return out;
}

function installParsers(app: FastifyInstance): void {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, raw, done) => {
    const s = String(raw);
    req.rawBody = s;
    if (!s.trim()) return done(null, {});
    try {
      done(null, JSON.parse(s));
    } catch {
      const err = new Error('The request body is not valid JSON') as Error & { statusCode?: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (req, raw, done) => {
    const s = String(raw);
    req.rawBody = s;
    done(null, formToObject(s));
  });
  app.addContentTypeParser('*', { parseAs: 'string' }, (req, raw, done) => {
    const s = String(raw);
    req.rawBody = s;
    const t = s.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        return done(null, JSON.parse(t));
      } catch {
        return done(null, {});
      }
    }
    done(null, t ? formToObject(t) : {});
  });
}

function redactHeaders(req: FastifyRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const val = Array.isArray(v) ? v.join(', ') : String(v ?? '');
    if (k === 'authorization') {
      const basic = /^basic\s+(.+)$/i.exec(val);
      if (basic) {
        const user = Buffer.from(basic[1], 'base64').toString('utf8').split(':')[0];
        out[k] = `Basic ${user}:***`;
      } else out[k] = val.replace(/^(bearer\s+.{6}).*$/i, '$1***');
    } else if (k === 'x-client-secret') out[k] = '***';
    else if (k === 'x-cf-signature') out[k] = `${val.slice(0, 12)}***`;
    else out[k] = val;
  }
  return out;
}

function notFound(reply: FastifyReply, path: string): FastifyReply {
  const env = envelopeFor(path);
  if (env === 'razorpay') return rzpError(reply, 404, 'The requested URL was not found on the server.');
  if (env === 'legacy') return cfLegacy(reply, 404, '404', 'Not Found');
  if (env === 'cashfree') return cfError(reply, 404, 'requested resource not found', 'request_failed', 'invalid_request_error');
  reply.request.responseText = JSON.stringify({ error: 'not found', path });
  return reply.code(404).type('application/json').send(reply.request.responseText);
}

function chaosFailure(reply: FastifyReply, path: string, status: number, message: string, code: string): FastifyReply {
  const env = envelopeFor(path);
  if (env === 'razorpay') return rzpError(reply, status, message, { code: status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST_ERROR' });
  if (env === 'legacy') return cfLegacy(reply, status, String(status), message);
  if (env === 'cashfree') return cfError(reply, status, message, code, status >= 500 ? 'api_error' : 'invalid_request_error');
  reply.request.responseText = JSON.stringify({ error: message, code });
  return reply.code(status).type('application/json').send(reply.request.responseText);
}

function seedStore(ctx: Ctx): void {
  const file = ctx.cfg.seedFile;
  if (!file || !existsSync(file) || !ctx.store.isEmpty()) return;
  try {
    const seed = JSON.parse(readFileSync(file, 'utf8')) as { balances?: Record<string, number>; entities?: Array<{ type: string; id: string; provider: string; parentId?: string; data: Json }> };
    for (const [acc, v] of Object.entries(seed.balances ?? {})) {
      if ((acc === 'razorpayx' || acc === 'cashfree_payouts') && Number.isFinite(Number(v))) ctx.settings.setBalance(acc, Number(v));
    }
    for (const e of seed.entities ?? []) ctx.store.put(e.type, e.id, e.data, { provider: e.provider, parentId: e.parentId });
    ctx.log(`seeded store from ${file}`);
  } catch (err) {
    ctx.log(`seed file ${file} could not be loaded`, err);
  }
}

function buildApi(ctx: Ctx, cfg: Config, logLevel: string): { app: FastifyInstance; deps: ReturnType<typeof registerAll> } {
  const app = Fastify({ logger: { level: logLevel }, disableRequestLogging: true, trustProxy: true, bodyLimit: 5 * 1024 * 1024, ignoreTrailingSlash: true });
  installParsers(app);

  app.addHook('onRequest', async (req, reply) => {
    req.startedAt = Date.now();
    const path = pathOf(req.url);
    req.providerLabel = providerFor(path);
    const host = hostOf(req);
    const group = cfg.hostMap[host];
    req.hostGroup = group ?? 'path';
    if (group && GROUP_PREFIXES[group] && !GROUP_PREFIXES[group].some((p) => path === p || path.startsWith(p))) {
      return notFound(reply, path);
    }
    if (isApiPath(path)) {
      const chaos = ctx.chaos.next(path);
      if (chaos.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, chaos.delayMs));
      if (chaos.fail) {
        req.scenario = `chaos:${chaos.fail.code}`;
        return chaosFailure(reply, path, chaos.fail.status, chaos.fail.message, chaos.fail.code);
      }
    }
    return undefined;
  });

  app.addHook('onSend', async (req, reply, payload) => {
    if (req.responseText === undefined && typeof payload === 'string') req.responseText = payload;
    if (pathOf(req.url).startsWith('/_checkout/')) {
      reply.header('access-control-allow-origin', header(req, 'origin') ?? '*');
      reply.header('vary', 'Origin');
    }
    return payload;
  });

  app.addHook('onResponse', async (req, reply) => {
    const path = pathOf(req.url);
    const entry: RequestLog = {
      id: rid('req', 16),
      ts: Date.now(),
      virtualTs: ctx.clock.now(),
      host: header(req, 'host') ?? '',
      group: req.hostGroup ?? 'path',
      provider: req.providerLabel ?? providerFor(path),
      method: req.method,
      url: req.url,
      path,
      status: reply.statusCode,
      latencyMs: Date.now() - (req.startedAt ?? Date.now()),
      credential: req.credential,
      requestHeaders: redactHeaders(req),
      requestBody: req.rawBody ? req.rawBody.slice(0, BODY_LOG_MAX) : undefined,
      responseBody: req.responseText ? req.responseText.slice(0, BODY_LOG_MAX) : undefined,
      scenario: req.scenario,
    };
    ctx.store.addRequest(entry);
  });

  app.setNotFoundHandler((req, reply) => notFound(reply, pathOf(req.url)));

  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) ctx.log(`unhandled error on ${req.method} ${req.url}`, err);
    const path = pathOf(req.url);
    const env = envelopeFor(path);
    const message = status >= 500 ? 'We are facing some trouble completing your request at the moment. Please try again shortly.' : err.message;
    if (env === 'razorpay') return rzpError(reply, status, message, { code: status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST_ERROR' });
    if (env === 'legacy') return cfLegacy(reply, status, String(status), message);
    if (env === 'cashfree') return cfError(reply, status, message, status >= 500 ? 'internal_error' : 'request_invalid', status >= 500 ? 'api_error' : 'invalid_request_error');
    reply.request.responseText = JSON.stringify({ ok: false, error: { code: 'error', message } });
    return reply.code(status).type('application/json').send(reply.request.responseText);
  });

  const deps = registerAll(app, ctx);
  return { app, deps };
}

function registerAll(app: FastifyInstance, ctx: Ctx) {
  const razorpay = registerRazorpay(app, ctx);
  const razorpayx = registerRazorpayx(app, ctx);
  const cashfree = registerCashfreePg(app, ctx);
  const autocollect = registerAutoCollect(app, ctx);
  const payouts = registerCashfreePayouts(app, ctx);
  const vrs = registerVrs(app, ctx);
  registerAppStores(app);
  registerCheckout(app, ctx, { razorpay, cashfree, vrs });
  return { razorpay, razorpayx, cashfree, autocollect, payouts, vrs };
}

async function main(): Promise<void> {
  const cfg = loadConfig();
  const logLevel = process.env.PAYMENTS_LOG_LEVEL ?? 'info';
  initRandom(cfg.seed);
  const clock = new Clock();
  const persistence = cfg.store === 'sqlite' ? await createSqlitePersistence(cfg.sqlitePath) : null;
  const store = new Store(persistence, cfg.requestLogMax, () => clock.now());
  clock.attach(store);

  const admin = Fastify({ logger: { level: logLevel }, disableRequestLogging: true, trustProxy: true, bodyLimit: 64 * 1024 * 1024, ignoreTrailingSlash: true });
  installParsers(admin);
  const log = (msg: string, err?: unknown) => {
    if (err) admin.log.error({ err }, msg);
    else admin.log.info(msg);
  };

  const settings = new SettingsService(cfg, store);
  const jobs = new Jobs(store, clock, log);
  const webhooks = new Webhooks(cfg, store, clock, settings, log);
  const scenarios = new Scenarios(store);
  const chaos = new Chaos(store);
  const ctx: Ctx = { cfg, store, clock, jobs, webhooks, scenarios, chaos, settings, transitions: new Transitions(), log };

  const { app: api, deps } = buildApi(ctx, cfg, logLevel);
  seedStore(ctx);

  const startedAt = Date.now();
  registerAdmin(admin, ctx, { razorpay: deps.razorpay, razorpayx: deps.razorpayx, autocollect: deps.autocollect, payouts: deps.payouts, startedAt });
  admin.setNotFoundHandler((req, reply) => reply.code(404).type('application/json').send(JSON.stringify({ error: 'not found', path: pathOf(req.url) })));

  forwardToConsole(cfg.consoleUrl, (m) => log(m));

  const ticker = setInterval(() => {
    void jobs.tick();
    void webhooks.tick();
  }, 250);

  await api.listen({ host: cfg.host, port: cfg.port });
  await admin.listen({ host: cfg.host, port: cfg.adminPort });
  log(`payments emulator api on :${cfg.port}, inspector and admin on :${cfg.adminPort}, store ${store.driver}`);

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    log(`received ${signal}, shutting down`);
    clearInterval(ticker);
    await Promise.allSettled([api.close(), admin.close()]);
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
