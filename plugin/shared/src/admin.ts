import type { FastifyInstance } from 'fastify';
import type { PluginContext } from './context.js';
import { asRecord, asString } from './text.js';

export interface StatefulService {
  reset(): void | Promise<void>;
  snapshot(): unknown;
  restore(data: unknown): void | Promise<void>;
  stats?(): Record<string, unknown>;
}

export function registerAdmin(app: FastifyInstance, ctx: PluginContext, state: StatefulService): void {
  const startedAt = Date.now();

  app.get('/__admin/health', async () => ({
    ok: true,
    service: ctx.service,
    env: ctx.env,
    port: ctx.port,
    strict: ctx.strict,
    uptimeS: Math.round((Date.now() - startedAt) / 1000),
    now: ctx.clock.iso(),
    stats: state.stats?.() ?? {},
  }));

  app.get('/healthz', async () => ({ ok: true, service: ctx.service }));

  app.post('/__admin/reset', async () => {
    await state.reset();
    ctx.scenarios.reset();
    ctx.log.clear();
    ctx.clock.reset();
    ctx.hub.publish({ type: 'reset', summary: `${ctx.service} reset` });
    return { ok: true, service: ctx.service };
  });

  app.get('/__admin/snapshot', async () => ({
    service: ctx.service,
    at: ctx.clock.iso(),
    state: state.snapshot(),
    scenarios: ctx.scenarios.snapshot(),
    clock: ctx.clock.state(),
  }));

  const restore = async (body: unknown) => {
    const b = asRecord(body);
    if (asString(b.service) && b.service !== ctx.service) {
      throw Object.assign(new Error(`snapshot belongs to "${String(b.service)}", not "${ctx.service}"`), { statusCode: 400 });
    }
    await state.restore(b.state);
    ctx.scenarios.restore(b.scenarios);
    ctx.clock.restore(asRecord(b.clock));
    ctx.hub.publish({ type: 'restore', summary: `${ctx.service} restored` });
    return { ok: true, service: ctx.service };
  };
  app.post('/__admin/snapshot', async (req) => restore(req.body));
  app.post('/__admin/restore', async (req) => restore(req.body));

  app.get('/__admin/scenarios', async () => ({ definitions: ctx.scenarios.definitions(), active: ctx.scenarios.list() }));
  app.get('/__admin/scenario', async () => ({ definitions: ctx.scenarios.definitions(), active: ctx.scenarios.list() }));

  app.post('/__admin/scenario', async (req) => {
    const b = asRecord(req.body);
    const items = Array.isArray(b.scenarios) ? (b.scenarios as unknown[]).map(asRecord) : [b];
    const set = items.map((s) =>
      ctx.scenarios.set({
        id: String(s.id ?? s.scenario ?? ''),
        target: asString(s.target ?? s.to ?? s.phone ?? s.token),
        params: asRecord(s.params),
        times: typeof s.times === 'number' ? s.times : s.times !== undefined ? Number(s.times) : undefined,
      }),
    );
    ctx.hub.publish({ type: 'scenario', summary: set.map((s) => `${s.id}${s.target ? `@${s.target}` : ''}`).join(', '), data: set });
    return { ok: true, active: ctx.scenarios.list() };
  });

  app.delete('/__admin/scenario', async (req) => {
    const q = asRecord(req.query);
    const removed = ctx.scenarios.clear(asString(q.id), asString(q.target));
    ctx.hub.publish({ type: 'scenario', summary: `cleared ${removed}` });
    return { ok: true, removed, active: ctx.scenarios.list() };
  });

  app.get('/__admin/requests', async (req) => {
    const q = asRecord(req.query);
    const limit = Math.min(2000, Number(q.limit ?? 200) || 200);
    const upstream = asString(q.upstream);
    return { items: ctx.log.list(limit, upstream ? (e) => e.upstream === upstream : undefined) };
  });

  app.delete('/__admin/requests', async () => {
    ctx.log.clear();
    return { ok: true };
  });

  app.get('/__admin/events', (req, reply) => {
    ctx.hub.sse(req, reply);
  });

  app.get('/__admin/clock', async () => ctx.clock.state());

  app.post('/__admin/clock', async (req) => {
    const b = asRecord(req.body);
    if (b.reset) ctx.clock.reset();
    if (b.unfreeze) ctx.clock.unfreeze();
    if (b.freeze !== undefined && b.freeze !== false) ctx.clock.freeze(b.freeze === true ? undefined : (b.freeze as number | string));
    if (b.set !== undefined) ctx.clock.set(b.set as number | string);
    if (b.advanceMs !== undefined) ctx.clock.advance(Number(b.advanceMs));
    if (b.advance !== undefined) ctx.clock.advance(Number(b.advance) * 1000);
    const s = ctx.clock.state();
    ctx.hub.publish({ type: 'clock', summary: `clock → ${s.iso}`, data: s });
    return s;
  });
}
