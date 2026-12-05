import { createServer, type Server } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { attachConsole } from './console.ts';
import type { App, ReqCtx } from './context.ts';
import { prefillWindow } from './engine/hashtags.ts';
import { Scenarios } from './engine/scenarios.ts';
import { redactToken } from './engine/tokens.ts';
import { GE, GoogleError, GraphError, sendGoogle, sendGraph } from './lib/http.ts';
import { setGlobalSeed } from './lib/prng.ts';
import { layout } from './pages/velvet.ts';
import { registerAdmin } from './routes/admin.ts';
import { registerFbGraph } from './routes/fb-graph.ts';
import { registerGoogleAccounts } from './routes/g-accounts.ts';
import { registerGoogleApis } from './routes/g-apis.ts';
import { registerGoogleOauth2 } from './routes/g-oauth2.ts';
import { registerYta } from './routes/g-yta.ts';
import { registerIgApi } from './routes/ig-api.ts';
import { registerIgGraph } from './routes/ig-graph.ts';
import { registerIgWeb } from './routes/ig-web.ts';
import { Store } from './store.ts';
import { knownHostsList, resolveVhost, rewriteUrl, type Vhost, VHOSTS } from './vhost.ts';

setGlobalSeed(config.seed);

const store = new Store();
const scenarios = new Scenarios(store);
const ctx: App = { store, scenarios };

scenarios.onActivate('fb.hashtag_cap', (rule) => {
  const target = store.persona(rule.scope.personaId) ?? store.personas('house')[0];
  if (target) prefillWindow(store, target.igUserId);
});

attachConsole(store);

const extraServers: Server[] = [];

const fastify = Fastify({
  logger: { level: config.logLevel },
  disableRequestLogging: true,
  ignoreTrailingSlash: true,
  bodyLimit: 64 * 1024 * 1024,
  trustProxy: true,
  rewriteUrl: (req) => rewriteUrl(req),
  serverFactory: (handler) => {
    const main = createServer(handler);
    for (const v of VHOSTS) if (v.port !== config.portBase) extraServers.push(createServer(handler));
    return main;
  },
});

fastify.removeContentTypeParser('application/json');
fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, raw, done) => {
  const text = typeof raw === 'string' ? raw : raw.toString('utf8');
  if (!text.trim()) {
    done(null, {});
    return;
  }
  try {
    done(null, JSON.parse(text));
  } catch (e) {
    const err = e as FastifyError;
    err.statusCode = 400;
    done(err, undefined);
  }
});
fastify.addContentTypeParser('text/plain', { parseAs: 'string' }, (_req, raw, done) => done(null, raw));
await fastify.register(formbody);

fastify.decorateRequest('hx', null as unknown as ReqCtx);

function stripVhostPrefix(url: string): string {
  return url.replace(/^\/__vh\/[a-z0-9-]+/, '') || '/';
}

function redactUrl(url: string): string {
  return url.replace(/((?:access_token|input_token|refresh_token|client_secret|code|fb_exchange_token|assertion|id_token|token)=)([^&]+)/g, (_m, k: string, v: string) => `${k}${redactToken(decodeURIComponent(v))}`);
}

function headerSubset(req: FastifyRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ['host', 'x-forwarded-host', 'x-forwarded-proto', 'user-agent', 'content-type', 'authorization', 'accept']) {
    const v = req.headers[key];
    if (v === undefined) continue;
    const s = Array.isArray(v) ? v.join(', ') : v;
    out[key] = key === 'authorization' ? s.replace(/(Bearer|Basic)\s+(.+)/i, (_m, t: string, val: string) => `${t} ${redactToken(val)}`) : s;
  }
  return out;
}

function bodySnippet(req: FastifyRequest): string {
  if (req.body === undefined || req.body === null) return '';
  const text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  return redactUrl(text.replace(/"(client_secret|code_verifier|assertion)":"[^"]*"/g, '"$1":"…"')).slice(0, 2000);
}

fastify.addHook('onRequest', async (req, reply) => {
  req.hx = { personaId: null, tokenKind: null, token: null, scenario: null, vh: resolveVhost(req.raw), startedAt: performance.now(), resBody: '' };
  if (req.hx.vh?.def.id === 'admin') {
    reply.header('access-control-allow-origin', '*');
    reply.header('access-control-allow-methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    reply.header('access-control-allow-headers', 'content-type');
    if (req.method === 'OPTIONS') return reply.code(204).send();
  }
  return undefined;
});

function platformOf(vh: Vhost | undefined): 'graph' | 'google' | 'legacy' | 'html' | 'admin' {
  if (vh === 'ig-graph' || vh === 'fb-graph') return 'graph';
  if (vh === 'g-oauth2' || vh === 'g-apis' || vh === 'g-yta') return 'google';
  if (vh === 'ig-api') return 'legacy';
  if (vh === 'admin') return 'admin';
  return 'html';
}

function personaFromRequest(req: FastifyRequest): string | null {
  const q = (req.query ?? {}) as Record<string, unknown>;
  const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const auth = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const raw = [q['access_token'], b['access_token'], b['refresh_token'], auth].find((v) => typeof v === 'string' && v) as string | undefined;
  return raw ? (store.token(raw)?.personaId ?? null) : null;
}

fastify.addHook('preHandler', async (req, reply) => {
  const vh = req.hx.vh?.def.id;
  if (!vh || vh === 'admin') return;
  const match = { route: stripVhostPrefix((req.url.split('?')[0] ?? '/')), vhost: req.hx.vh?.def.host ?? null, personaId: personaFromRequest(req) };
  const reset = scenarios.take('net.reset', match);
  if (reset) {
    req.hx.scenario = reset.preset;
    reply.hijack();
    req.raw.socket.destroy();
    return reply;
  }
  const slow = scenarios.find('net.slow', match);
  if (slow) {
    scenarios.hit(slow);
    req.hx.scenario = slow.preset;
    await sleep(Math.min(120_000, Math.max(0, Number(slow.params['ms'] ?? 3000))));
  }
  const fail = scenarios.take('net.5xx', match);
  if (fail) {
    req.hx.scenario = fail.preset;
    const status = Math.min(599, Math.max(500, Number(fail.params['status'] ?? 503)));
    const kind = platformOf(vh);
    if (kind === 'graph') return sendGraph(reply, GE.transient(status));
    if (kind === 'google') return sendGoogle(reply, new GoogleError(status, status === 503 ? 'backendError' : 'internalError', 'Backend Error', 'global'));
    return reply.code(status).type('text/plain; charset=utf-8').send(status === 503 ? 'Service Unavailable' : 'Internal Server Error');
  }
  return undefined;
});

fastify.addHook('onSend', async (req, _reply, payload) => {
  if (req.hx && (typeof payload === 'string' || Buffer.isBuffer(payload))) {
    const text = typeof payload === 'string' ? payload : payload.toString('utf8');
    req.hx.resBody = text.slice(0, 4000);
  }
  return payload;
});

fastify.addHook('onResponse', async (req, reply) => {
  const vh = req.hx?.vh?.def;
  if (vh?.id === 'admin' && (req.method === 'GET' || req.method === 'OPTIONS')) return;
  const original = req.originalUrl || req.url;
  store.logRequest({
    ts: store.now(),
    realTs: new Date().toISOString(),
    vhost: vh?.id ?? 'unknown',
    host: vh?.host ?? String(req.headers.host ?? ''),
    method: req.method,
    url: redactUrl(original),
    route: (stripVhostPrefix(req.url).split('?')[0] ?? '/') || '/',
    status: reply.statusCode,
    latencyMs: Math.round((performance.now() - (req.hx?.startedAt ?? performance.now())) * 10) / 10,
    personaId: req.hx?.personaId ?? null,
    tokenKind: req.hx?.tokenKind ?? null,
    scenario: req.hx?.scenario ?? null,
    reqHeaders: headerSubset(req),
    reqBody: bodySnippet(req),
    resBody: redactUrl(req.hx?.resBody ?? ''),
  });
});

function wrapUnknown(err: FastifyError): { status: number; message: string } {
  const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
  return { status, message: err.message };
}

function errorHandlerFor(kind: ReturnType<typeof platformOf>) {
  return (err: FastifyError, req: FastifyRequest, reply: FastifyReply) => {
    if (err instanceof GraphError) return sendGraph(reply, err);
    if (err instanceof GoogleError) return sendGoogle(reply, err);
    const { status, message } = wrapUnknown(err);
    if (status >= 500) req.log.error({ err }, 'social emulator error');
    if (kind === 'graph') return sendGraph(reply, status >= 500 ? GE.transient(500) : new GraphError(400, 100, `(#100) ${message}`));
    if (kind === 'google') return sendGoogle(reply, new GoogleError(status, status >= 500 ? 'backendError' : 'badRequest', message));
    if (kind === 'legacy') return reply.code(status >= 500 ? 500 : 400).send({ error_type: 'OAuthException', code: status >= 500 ? 500 : 400, error_message: message });
    return reply.code(status).type('text/html; charset=utf-8').send(layout('Error', `<section class="card xl"><p class="h1">Something went wrong</p><div class="error-box">${message.replace(/</g, '&lt;')}</div></section>`));
  };
}

fastify.setNotFoundHandler(async (req, reply) => {
  const vh = req.hx?.vh?.def.id;
  const path = stripVhostPrefix(req.url.split('?')[0] ?? '/');
  if (!vh) {
    return reply.code(421).send({
      error: 'misdirected_request',
      message: `Host ${String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')} is not served by @velvet-plugin/social.`,
      knownHosts: knownHostsList(),
    });
  }
  const kind = platformOf(vh);
  if (kind === 'graph') {
    return sendGraph(reply, new GraphError(400, 100, `Unsupported ${req.method.toLowerCase()} request. Please read the Graph API documentation at https://developers.facebook.com/docs/graph-api`, 33, 'GraphMethodException'));
  }
  if (kind === 'google') return sendGoogle(reply, new GoogleError(404, 'notFound', `Not Found: ${path}`, 'global', 'NOT_FOUND'));
  if (kind === 'legacy') return reply.code(404).send({ error_type: 'OAuthException', code: 404, error_message: `Unknown path ${path}` });
  if (kind === 'admin') return reply.code(404).send({ error: { code: 'NOT_FOUND', message: `No admin route ${req.method} ${path}` } });
  return reply
    .code(404)
    .type('text/html; charset=utf-8')
    .send(layout('Not Found', `<section class="card xl"><p class="h1">Sorry, this page isn't available.</p><p class="muted">${path.replace(/</g, '&lt;')}</p></section>`));
});

const registrations: Array<[Vhost, (f: FastifyInstance, app: App) => void]> = [
  ['admin', registerAdmin],
  ['ig-web', registerIgWeb],
  ['ig-api', registerIgApi],
  ['ig-graph', registerIgGraph],
  ['fb-graph', registerFbGraph],
  ['g-accounts', registerGoogleAccounts],
  ['g-oauth2', registerGoogleOauth2],
  ['g-apis', registerGoogleApis],
  ['g-yta', registerYta],
];

for (const [vh, register] of registrations) {
  await fastify.register(
    async (f) => {
      if (vh !== 'admin') f.setErrorHandler(errorHandlerFor(platformOf(vh)));
      register(f, ctx);
    },
    { prefix: `/__vh/${vh}` },
  );
}

const housekeeping = setInterval(() => {
  try {
    store.materializePublicPosts();
    scenarios.prune();
    store.pruneTokens();
    store.save();
  } catch (e) {
    fastify.log.error({ err: e }, 'housekeeping failed');
  }
}, config.snapshotIntervalMs);
housekeeping.unref();

async function shutdown(signal: string): Promise<void> {
  fastify.log.info(`received ${signal}, saving state`);
  clearInterval(housekeeping);
  store.save(true);
  await Promise.allSettled(extraServers.map((s) => new Promise<void>((r) => s.close(() => r()))));
  await fastify.close();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await fastify.listen({ port: config.portBase, host: config.bindHost });
const others = VHOSTS.filter((v) => v.port !== config.portBase);
await Promise.all(
  extraServers.map(
    (server, i) =>
      new Promise<void>((resolveListen, reject) => {
        const def = others[i];
        if (!def) return resolveListen();
        server.once('error', reject);
        server.listen(def.port, config.bindHost, () => resolveListen());
      }),
  ),
);
for (const v of VHOSTS) fastify.log.info(`${v.host.padEnd(34)} -> :${v.port}  ${v.label}`);
fastify.log.info(`seed=${config.seed} personas=${Object.keys(store.state.personas).length} media=${Object.keys(store.state.media).length} videos=${Object.keys(store.state.videos).length}`);
