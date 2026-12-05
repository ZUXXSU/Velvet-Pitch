import { readFile } from 'node:fs/promises';
import { extname, join, normalize as normalizePath } from 'node:path';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { loadConfig } from './config.ts';
import { Emulators, type SnapshotFile } from './emulators.ts';
import { EventStore, fromMailpit, type ConsoleEvent } from './store.ts';

const cfg = loadConfig();
const store = new EventStore(cfg.capacity);
const emulators = new Emulators(cfg);
const startedAt = Date.now();

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? 'info' },
  bodyLimit: 32 * 1024 * 1024,
  disableRequestLogging: process.env.LOG_REQUESTS !== '1',
});

app.addContentTypeParser('*', { parseAs: 'string' }, (_req, body, done) => {
  const text = String(body);
  try {
    done(null, text.trim() ? JSON.parse(text) : {});
  } catch {
    done(null, text);
  }
});

app.addHook('onSend', async (_req, reply, payload) => {
  reply.header('access-control-allow-origin', '*');
  reply.header('access-control-allow-headers', 'content-type');
  reply.header('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
  reply.header('x-velvet-plugin', 'console');
  return payload;
});

app.options('/*', async (_req, reply) => reply.status(204).send());

function q(req: FastifyRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries((req.query ?? {}) as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
  return out;
}

function normalize(item: Record<string, unknown>, source: string | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = { ...item };
  if (out.service === undefined && source) out.service = source;
  if (out.type === undefined && typeof out.kind === 'string') out.type = out.kind;
  if (out.ts === undefined && typeof out.at === 'string') out.ts = out.at;
  const data = out.data && typeof out.data === 'object' ? (out.data as Record<string, unknown>) : undefined;
  if (data && out.type === 'request') {
    if (out.method === undefined && typeof data.method === 'string') out.method = data.method;
    if (out.path === undefined && typeof data.path === 'string') out.path = data.path;
    if (out.status === undefined && typeof data.status === 'number') out.status = data.status;
    if (out.ms === undefined && typeof data.latencyMs === 'number') out.ms = data.latencyMs;
    if (out.upstream === undefined && typeof data.provider === 'string') out.upstream = data.provider;
    if (out.summary === undefined && typeof data.method === 'string' && typeof data.path === 'string') out.summary = `${data.method} ${data.path} ${String(data.status ?? '')}`.trim();
  }
  return out;
}

function ingest(body: unknown): number {
  const items = Array.isArray(body) ? body : [body];
  let n = 0;
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const source = typeof rec.source === 'string' ? rec.source : undefined;
    const nested = Array.isArray(rec.events) ? rec.events : [rec];
    for (const e of nested) {
      if (e && typeof e === 'object') {
        store.add(normalize(e as Record<string, unknown>, source));
        n++;
      }
    }
  }
  return n;
}

const ingestHandler = async (req: FastifyRequest, reply: FastifyReply) => {
  const n = ingest(req.body);
  return reply.status(202).send({ ok: true, accepted: n });
};

app.post('/', ingestHandler);
app.post('/ingest', ingestHandler);
app.post('/events', ingestHandler);
app.post('/api/events', ingestHandler);

app.post('/ingest/mailpit', async (req, reply) => {
  store.add(fromMailpit(req.body));
  return reply.status(202).send({ ok: true });
});

app.get('/events', (req, reply) => {
  const query = q(req);
  const service = query.service;
  reply.hijack();
  const res = reply.raw;
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'access-control-allow-origin': '*',
    'x-accel-buffering': 'no',
  });
  const send = (event: string, data: unknown, id?: number) => {
    res.write(`${id !== undefined ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const lastId = Number(req.headers['last-event-id'] ?? query.since ?? NaN);
  send('hello', { ts: Date.now(), stats: store.stats() });
  if (Number.isFinite(lastId)) for (const e of store.list({ since: lastId, service, limit: 1000 })) send('event', e, e.seq);
  const onEvent = (e: ConsoleEvent) => {
    if (service && e.service !== service) return;
    send('event', e, e.seq);
  };
  const onClear = () => send('cleared', { ts: Date.now() });
  const heartbeat = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 15000);
  store.on('event', onEvent);
  store.on('cleared', onClear);
  req.raw.on('close', () => {
    clearInterval(heartbeat);
    store.off('event', onEvent);
    store.off('cleared', onClear);
  });
});

app.get('/api/events', async (req) => {
  const query = q(req);
  return {
    items: store.list({
      limit: query.limit ? Number(query.limit) : undefined,
      service: query.service || undefined,
      type: query.type || undefined,
      q: query.q || undefined,
      since: query.since ? Number(query.since) : undefined,
    }),
    stats: store.stats(),
  };
});

app.delete('/api/events', async () => {
  store.clear();
  return { ok: true };
});

app.get('/api/otp', async (req) => ({ items: store.latestOtps(q(req).to) }));

app.get('/api/otp/latest', async (req, reply) => {
  const query = q(req);
  const to = query.to;
  if (!to) return reply.status(400).send({ error: 'to is required' });
  const waitMs = Math.min(30000, Math.max(0, Number.parseInt(query.wait ?? '0', 10) * (String(query.wait ?? '').endsWith('ms') ? 1 : 1000) || 0));
  const since = query.since ? Number(query.since) : 0;
  const pick = () => store.latestOtps(to).find((o) => o.at > since);
  const found = pick();
  if (found || waitMs === 0) return found ? found : reply.status(404).send({ error: 'no otp yet', to });
  return new Promise((resolveWait) => {
    const timer = setTimeout(() => {
      store.off('event', onEvent);
      resolveWait(reply.status(404).send({ error: 'no otp yet', to }));
    }, waitMs);
    const onEvent = () => {
      const hit = pick();
      if (!hit) return;
      clearTimeout(timer);
      store.off('event', onEvent);
      resolveWait(hit);
    };
    store.on('event', onEvent);
  });
});

app.get('/api/config', async () => ({
  appEnv: cfg.appEnv,
  startedAt,
  emulators: emulators.list().map((d) => emulators.publicView(d)),
  presets: cfg.presets,
}));

app.get('/api/emulators', async () => ({ items: emulators.list().map((d) => emulators.publicView(d)) }));

app.get('/api/health', async () => {
  const items = await emulators.health();
  return { ok: items.every((i) => i.ok), up: items.filter((i) => i.ok).length, total: items.length, items, console: { ok: true, uptimeS: Math.round((Date.now() - startedAt) / 1000), stats: store.stats() } };
});

app.post('/api/reset', async (req) => {
  const body = (req.body ?? {}) as { only?: string[]; keepEvents?: boolean };
  const results = await emulators.resetAll(Array.isArray(body.only) ? body.only : undefined);
  if (!body.keepEvents) store.clear();
  store.add({ service: 'console', type: 'reset', summary: `reset ${results.filter((r) => r.ok).length}/${results.length} emulators`, data: results });
  return { ok: results.every((r) => r.ok), results };
});

app.post('/api/clock', async (req) => {
  const results = await emulators.clockAll(req.body ?? {});
  store.add({ service: 'console', type: 'clock', summary: `clock change sent to ${results.length} emulators`, data: { request: req.body, results } });
  return { ok: results.every((r) => r.ok), results };
});

app.get('/api/emulators/:id/health', async (req, reply) => {
  const def = emulators.get((req.params as { id: string }).id);
  if (!def) return reply.status(404).send({ error: 'unknown emulator' });
  return emulators.call(def, def.health);
});

app.post('/api/emulators/:id/reset', async (req, reply) => {
  const def = emulators.get((req.params as { id: string }).id);
  if (!def) return reply.status(404).send({ error: 'unknown emulator' });
  const r = await emulators.call(def, def.reset);
  store.add({ service: 'console', type: 'reset', summary: `reset ${def.id}: ${r.ok ? 'ok' : r.error ?? r.status}`, data: r });
  return r;
});

app.get('/api/emulators/:id/scenarios', async (req, reply) => {
  const def = emulators.get((req.params as { id: string }).id);
  if (!def) return reply.status(404).send({ error: 'unknown emulator' });
  return emulators.call(def, def.scenarios);
});

app.post('/api/emulators/:id/scenarios', async (req, reply) => {
  const def = emulators.get((req.params as { id: string }).id);
  if (!def) return reply.status(404).send({ error: 'unknown emulator' });
  const r = await emulators.call(def, def.scenarioSet, req.body ?? {});
  store.add({ service: 'console', type: 'scenario', summary: `scenario on ${def.id}: ${r.ok ? 'applied' : r.error ?? r.status}`, data: { request: req.body, result: r.body } });
  return r;
});

app.delete('/api/emulators/:id/scenarios', async (req, reply) => {
  const def = emulators.get((req.params as { id: string }).id);
  if (!def) return reply.status(404).send({ error: 'unknown emulator' });
  return emulators.call(def, def.scenarioClear, undefined, q(req));
});

app.get('/api/presets', async () => ({ items: cfg.presets }));

app.post('/api/presets/:id/apply', async (req, reply) => {
  const preset = cfg.presets.find((p) => p.id === (req.params as { id: string }).id);
  if (!preset) return reply.status(404).send({ error: 'unknown preset' });
  const r = await emulators.applyPreset(preset);
  store.add({ service: 'console', type: 'preset', summary: `preset ${preset.label}`, data: r });
  return { ok: r.applied.every((a) => a.ok), ...r };
});

app.post('/api/scenarios/clear', async () => {
  const results = await emulators.clearScenarios();
  store.add({ service: 'console', type: 'scenario', summary: 'cleared all scenarios', data: results });
  return { ok: results.every((r) => r.ok), results };
});

app.get('/api/snapshots', async () => ({ items: await emulators.listSnapshots() }));

app.post('/api/snapshots', async (req) => {
  const body = (req.body ?? {}) as { name?: string; file?: SnapshotFile };
  if (body.file && typeof body.file === 'object') return emulators.saveSnapshot({ ...body.file, name: body.name ?? body.file.name });
  const file = await emulators.snapshot(body.name ?? `snapshot-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  store.add({ service: 'console', type: 'snapshot', summary: `snapshot ${file.name} (${Object.keys(file.services).length} emulators)` });
  return file;
});

app.get('/api/snapshots/:name', async (req, reply) => {
  const file = await emulators.readSnapshot((req.params as { name: string }).name);
  if (!file) return reply.status(404).send({ error: 'unknown snapshot' });
  reply.header('content-disposition', `attachment; filename="${file.name}.json"`);
  return file;
});

app.post('/api/snapshots/:name/restore', async (req, reply) => {
  const file = await emulators.readSnapshot((req.params as { name: string }).name);
  if (!file) return reply.status(404).send({ error: 'unknown snapshot' });
  const results = await emulators.restore(file);
  store.add({ service: 'console', type: 'restore', summary: `restored ${file.name}`, data: results });
  return { ok: results.every((r) => r.ok || r.skipped), results };
});

app.delete('/api/snapshots/:name', async (req) => ({ ok: await emulators.deleteSnapshot((req.params as { name: string }).name) }));

app.get('/healthz', async () => ({ ok: true, service: 'console' }));

app.get('/__admin/health', async () => ({ ok: true, service: 'console', env: cfg.appEnv, port: cfg.port, uptimeS: Math.round((Date.now() - startedAt) / 1000), stats: store.stats() }));

app.post('/__admin/reset', async () => {
  store.clear();
  return { ok: true, service: 'console' };
});

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

async function serveStatic(rel: string, reply: FastifyReply) {
  const clean = normalizePath(rel).replace(/^([/\\])+/, '');
  if (clean.startsWith('..')) return reply.status(404).send({ error: 'not found' });
  try {
    const buf = await readFile(join(cfg.publicDir, clean));
    reply.header('cache-control', 'no-cache');
    return reply.type(TYPES[extname(clean)] ?? 'application/octet-stream').send(buf);
  } catch {
    return reply.status(404).send({ error: 'not found' });
  }
}

app.get('/', async (_req, reply) => serveStatic('index.html', reply));
app.get('/assets/*', async (req, reply) => serveStatic((req.params as { '*': string })['*'], reply));

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close().catch(() => undefined);
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: cfg.port, host: cfg.host });
store.add({ service: 'console', type: 'boot', summary: `Velvet Pitch Local Console listening on :${cfg.port} with ${cfg.emulators.length} emulators` });
