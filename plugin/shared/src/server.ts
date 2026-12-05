import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { registerAdmin, type StatefulService } from './admin.js';
import { clock } from './clock.js';
import type { PluginContext } from './context.js';
import { assertLocalEnv, envInt, envStr, isStrict, trimSlash } from './env.js';
import { EventHub } from './events.js';
import { createHostRouter, type HostRoute } from './host-router.js';
import { RequestLog, type RequestLogOptions } from './request-log.js';
import { ScenarioRegistry, type ScenarioDef } from './scenarios.js';
import './types.js';

export interface PluginServerOptions {
  service: string;
  defaultPort: number;
  scenarios?: ScenarioDef[];
  routes?: HostRoute[];
  passthrough?: string[];
  upstreamHeader?: string;
  bodyLimit?: number;
  log?: RequestLogOptions;
}

export interface PluginServer {
  app: FastifyInstance;
  ctx: PluginContext;
  upstreamOf: (url: string) => string | undefined;
}

export function createPluginServer(opts: PluginServerOptions): PluginServer {
  const env = assertLocalEnv(opts.service);
  const port = envInt('PORT', opts.defaultPort);
  const router = createHostRouter(opts.routes ?? [], { header: opts.upstreamHeader, passthrough: opts.passthrough });
  const app = Fastify({
    logger: { level: envStr('LOG_LEVEL', 'info') },
    bodyLimit: opts.bodyLimit ?? 10 * 1024 * 1024,
    trustProxy: true,
    rewriteUrl: router.rewriteUrl,
    disableRequestLogging: envStr('LOG_REQUESTS') !== '1',
  });

  const ctx: PluginContext = {
    service: opts.service,
    port,
    env,
    strict: isStrict(),
    publicUrl: trimSlash(envStr('PUBLIC_URL', `http://localhost:${port}`)),
    hub: new EventHub(opts.service, envStr('PLUGIN_CONSOLE_URL')),
    scenarios: new ScenarioRegistry(opts.scenarios ?? []),
    log: new RequestLog(envInt('PLUGIN_LOG_CAPACITY', 2000)),
    clock,
  };

  app.removeContentTypeParser(['application/json', 'text/plain']);
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    const text = String(body);
    req.rawBody = text;
    if (!text.trim()) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch {
      done(Object.assign(new Error('Malformed JSON body'), { statusCode: 400 }), undefined);
    }
  });
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (req, body, done) => {
    const text = String(body);
    req.rawBody = text;
    done(null, Object.fromEntries(new URLSearchParams(text)));
  });
  app.addContentTypeParser('*', { parseAs: 'string' }, (req, body, done) => {
    const text = String(body);
    req.rawBody = text;
    const t = text.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        return done(null, JSON.parse(t));
      } catch {
        return done(null, text);
      }
    }
    done(null, text);
  });

  app.addHook('onRequest', async (req) => {
    req.upstream = router.upstreamOf(req.url);
  });

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('x-velvet-plugin', opts.service);
    return payload;
  });

  ctx.log.install(app, ctx.hub, opts.log);

  app.setErrorHandler((err: Error & { statusCode?: number; validation?: unknown }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) req.log.error(err);
    reply.status(status).send({ error: { message: err.message, status, service: opts.service } });
  });

  app.setNotFoundHandler((req, reply) => {
    ctx.hub.publish({ type: 'unmatched', method: req.method, path: req.url, upstream: req.upstream, status: 404, summary: `no route for ${req.method} ${req.url}` });
    reply.status(404).send({ error: { message: `${opts.service} emulator has no route for ${req.method} ${req.url}`, status: 404 } });
  });

  return { app, ctx, upstreamOf: router.upstreamOf };
}

export async function startPluginServer(server: PluginServer, state: StatefulService): Promise<void> {
  const { app, ctx } = server;
  registerAdmin(app, ctx, state);
  const host = envStr('HOST', '0.0.0.0');
  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'shutting down');
    await app.close().catch(() => undefined);
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  await app.listen({ port: ctx.port, host });
  ctx.hub.publish({ type: 'boot', summary: `${ctx.service} listening on ${host}:${ctx.port}` });
}

export function queryOrBody(req: FastifyRequest): Record<string, unknown> {
  const q = (req.query ?? {}) as Record<string, unknown>;
  const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};
  return { ...q, ...b };
}
