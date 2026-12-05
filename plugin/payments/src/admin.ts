import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CHAOS_DEFS } from './chaos.js';
import { parseDuration } from './config.js';
import { body, HttpError, params, query, type Ctx } from './context.js';
import { bus } from './events.js';
import type { AutoCollectService } from './providers/cashfree-autocollect.js';
import type { CashfreePayoutsService } from './providers/cashfree-payouts.js';
import type { RazorpayService } from './providers/razorpay.js';
import type { RazorpayxService } from './providers/razorpayx.js';
import { PAYMENT_OUTCOMES, PAYOUT_OUTCOMES, REFUND_OUTCOMES, VALIDATION_OUTCOMES, VRS_OUTCOMES, cheatSheet } from './scenarios.js';
import type { BalanceAccount } from './settings.js';
import { int, obj, pub, str, type Json } from './util.js';
import { CHANNELS, FAULTS, type Fault } from './webhooks.js';
import { inspectorPage } from './web/inspector.js';

export interface AdminDeps {
  razorpay: RazorpayService;
  razorpayx: RazorpayxService;
  autocollect: AutoCollectService;
  payouts: CashfreePayoutsService;
  startedAt: number;
}

const RAZORPAY_KEYS: Record<string, string> = {
  rzp_order: 'order',
  rzp_payment: 'payment',
  rzp_refund: 'refund',
  rzp_link: 'payment_link',
  rzp_va: 'virtual_account',
  rzp_settlement: 'settlement',
  rzpx_payout: 'payout',
  rzpx_validation: 'fund_account.validation',
  rzpx_contact: 'contact',
  rzpx_fund_account: 'fund_account',
};

function send(reply: FastifyReply, status: number, payload: unknown): FastifyReply {
  return reply.code(status).header('cache-control', 'no-store').type('application/json; charset=utf-8').send(JSON.stringify(payload));
}

function errorStatus(e: unknown): number {
  const s = (e as { status?: unknown }).status;
  return typeof s === 'number' && s >= 400 && s < 600 ? s : 400;
}

export function registerAdmin(app: FastifyInstance, ctx: Ctx, deps: AdminDeps): void {
  const pump = async () => {
    await ctx.jobs.tick();
    await ctx.webhooks.tick();
  };

  const wrap =
    (fn: (req: FastifyRequest, reply: FastifyReply) => unknown) =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      try {
        const out = await fn(req, reply);
        if (reply.sent) return reply;
        return send(reply, 200, out ?? { ok: true });
      } catch (e) {
        if (e instanceof HttpError) return send(reply, e.status, { error: e.message });
        return send(reply, errorStatus(e), { error: (e as Error).message, code: (e as { code?: string }).code });
      }
    };

  app.get('/', (_req, reply) => reply.redirect('/_ui'));
  app.get('/_ui', (_req, reply) => reply.code(200).header('cache-control', 'no-store').type('text/html; charset=utf-8').send(inspectorPage()));

  app.get('/_admin/health', wrap(() => ({
    ok: true,
    service: '@velvet-plugin/payments',
    store: ctx.store.driver,
    now: new Date(ctx.clock.now()).toISOString(),
    clockOffsetMs: ctx.clock.offsetMs(),
    uptimeSec: Math.round((Date.now() - deps.startedAt) / 1000),
  })));

  app.get('/_admin/config', wrap(() => {
    const c = ctx.cfg.credentials;
    return {
      ports: { api: ctx.cfg.port, admin: ctx.cfg.adminPort },
      publicBase: ctx.cfg.publicBase ?? null,
      store: ctx.store.driver,
      hostMap: ctx.cfg.hostMap,
      webhookTargets: ctx.cfg.webhookTargets,
      retryScheduleMs: ctx.cfg.retryScheduleMs,
      consoleUrl: ctx.cfg.consoleUrl ?? null,
      credentials: {
        razorpayKeyId: c.razorpay.keyId,
        razorpayxKeyId: c.razorpayx.keyId,
        razorpayxAccountNumber: c.razorpayx.accountNumber,
        cashfreeAppId: c.cashfreePg.appId,
        cashfreePayoutClientId: c.cashfreePayout.clientId,
        cashfreeVerificationClientId: c.cashfreeVerification.clientId,
        cashfreeAutoCollectClientId: c.cashfreeAutoCollect.clientId,
      },
      settings: ctx.settings.get(),
      balances: { razorpayx: ctx.settings.balance('razorpayx'), cashfree_payouts: ctx.settings.balance('cashfree_payouts') },
      transitions: ctx.transitions.all(),
      channels: CHANNELS,
      faults: FAULTS,
      outcomes: { payment: PAYMENT_OUTCOMES, payout: PAYOUT_OUTCOMES, refund: REFUND_OUTCOMES, validation: VALIDATION_OUTCOMES, vrs: VRS_OUTCOMES },
      cheatSheet: cheatSheet(),
    };
  }));

  app.get('/_admin/requests', wrap((req) => {
    const q = query(req);
    return { data: ctx.store.listRequests({ provider: q.provider, since: q.since ? Number(q.since) : undefined, limit: q.limit ? Number(q.limit) : undefined, status: q.status ? Number(q.status) : undefined }) };
  }));

  app.get('/_admin/requests/:id', wrap((req) => {
    const r = ctx.store.getRequest(params(req).id);
    if (!r) throw new HttpError(404, 'request not found');
    return r;
  }));

  app.get('/_admin/stream', (req, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write(`event: hello\ndata: ${JSON.stringify({ now: ctx.clock.now(), offset: ctx.clock.offsetMs() })}\n\n`);
    const kinds = ['request', 'entity', 'webhook', 'clock', 'scenario', 'reset', 'settings', 'balance'];
    const handlers = kinds.map((k) => {
      const h = (data: unknown) => {
        const payload = k === 'request' ? summarizeRequest(data) : data;
        res.write(`event: ${k}\ndata: ${JSON.stringify(payload ?? {})}\n\n`);
      };
      bus.on(k, h);
      return [k, h] as const;
    });
    const ping = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 15000);
    req.raw.on('close', () => {
      clearInterval(ping);
      for (const [k, h] of handlers) bus.off(k, h);
    });
  });

  app.get('/_admin/entities', wrap(() => ({ data: ctx.store.types(), transitions: ctx.transitions.all() })));

  app.get('/_admin/entities/:type', wrap((req) => {
    const q = query(req);
    const needle = (q.q ?? '').toLowerCase();
    const limit = Math.min(Math.max(Number(q.limit ?? 200) || 200, 1), 1000);
    const rows = ctx.store.rows(params(req).type).filter((r) => !needle || r.id.toLowerCase().includes(needle) || JSON.stringify(r.data).toLowerCase().includes(needle));
    return {
      data: rows.slice(0, limit).map((r) => ({ type: r.type, id: r.id, provider: r.provider, parentId: r.parentId ?? null, createdAt: r.createdAt, updatedAt: r.updatedAt, status: statusOf(r.data), data: r.data })),
      total: rows.length,
      transitions: ctx.transitions.list(params(req).type),
    };
  }));

  app.get('/_admin/entities/:type/:id', wrap((req) => {
    const { type, id } = params(req);
    const row = ctx.store.row(type, id);
    if (!row) throw new HttpError(404, `${type} ${id} not found`);
    return {
      ...row,
      public: pub(row.data),
      status: statusOf(row.data),
      transitions: ctx.transitions.list(type),
      webhooks: ctx.store.listWebhooks({ entityId: id, limit: 100 }).map(webhookSummary),
      children: ctx.store.rows(undefined, (_d, r) => r.parentId === id).map((r) => ({ type: r.type, id: r.id, status: statusOf(r.data) })),
    };
  }));

  app.post('/_admin/entities/:type/:id/transition', wrap(async (req) => {
    const { type, id } = params(req);
    const b = body(req);
    const to = str(b.to) ?? str(b.transition);
    if (!to) throw new HttpError(400, 'to is required');
    if (!ctx.store.row(type, id) && type !== 'rzp_settlement') throw new HttpError(404, `${type} ${id} not found`);
    const result = await ctx.transitions.run(type, id, to, b);
    await pump();
    return { ok: true, result: pub(result) };
  }));

  app.get('/_admin/webhooks', wrap((req) => {
    const q = query(req);
    return { data: ctx.store.listWebhooks({ channel: q.channel ?? q.provider, status: q.status, entityId: q.entityId, limit: q.limit ? Number(q.limit) : 300 }).map(webhookSummary) };
  }));

  app.get('/_admin/webhooks/faults', wrap(() => ({ data: ctx.webhooks.listFaults(), faults: FAULTS, channels: CHANNELS })));
  app.post('/_admin/webhooks/faults', wrap((req) => {
    const b = body(req);
    try {
      return ctx.webhooks.addFault({ channel: str(b.channel), provider: str(b.provider), event: str(b.event), fault: String(b.fault ?? ''), times: int(b.times), delayMs: b.delayMs !== undefined ? Number(b.delayMs) : undefined });
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
  }));
  app.delete('/_admin/webhooks/faults/:id', wrap((req) => ({ ok: ctx.webhooks.removeFault(params(req).id) })));

  app.get('/_admin/webhooks/:id', wrap((req) => {
    const w = ctx.store.getWebhook(params(req).id);
    if (!w) throw new HttpError(404, 'webhook not found');
    return w;
  }));

  app.post('/_admin/webhooks/:id/redeliver', wrap(async (req) => {
    const variant = str(body(req).variant) ?? 'same';
    if (!['same', 'resign', 'bad_signature', 'stale_timestamp', 'duplicate'].includes(variant)) throw new HttpError(400, 'variant must be same, resign, bad_signature, stale_timestamp or duplicate');
    const w = ctx.webhooks.redeliver(params(req).id, variant);
    if (!w) throw new HttpError(404, 'webhook not found');
    await pump();
    return webhookSummary(ctx.store.getWebhook(w.id) ?? w);
  }));

  app.post('/_admin/webhooks/:id/release', wrap(async (req) => {
    const w = ctx.webhooks.release(params(req).id);
    if (!w) throw new HttpError(404, 'webhook not found');
    await pump();
    return webhookSummary(ctx.store.getWebhook(w.id) ?? w);
  }));

  app.post('/_admin/webhooks/emit', wrap(async (req) => {
    const b = body(req);
    const channel = str(b.channel) ?? str(b.provider);
    const event = str(b.event);
    if (!channel || !CHANNELS.includes(channel as never)) throw new HttpError(400, `channel must be one of ${CHANNELS.join(', ')}`);
    if (!event) throw new HttpError(400, 'event is required');
    let payload: unknown = b.payload;
    if (typeof payload === 'string' && payload.trim().startsWith('{')) {
      try {
        payload = JSON.parse(payload);
      } catch {
        throw new HttpError(400, 'payload is not valid JSON');
      }
    }
    const entityType = str(b.entityType);
    const entityId = str(b.entityId);
    if ((payload === undefined || payload === null || payload === '') && entityType && entityId) payload = defaultPayload(ctx, channel, entityType, entityId);
    if (payload === undefined || payload === null || payload === '') throw new HttpError(400, 'payload or entityType + entityId is required');
    const faults = (Array.isArray(b.faults) ? b.faults : str(b.variant) ? [str(b.variant)] : []).map((f) => String(f)).filter((f) => FAULTS.includes(f as Fault)) as Fault[];
    const rows = ctx.webhooks.custom(channel, event, payload, { entityType, entityId, faults, delayMs: b.delayMs !== undefined ? Number(b.delayMs) : 0 });
    await pump();
    return { data: rows.map((r) => webhookSummary(ctx.store.getWebhook(r.id) ?? r)) };
  }));

  app.get('/_admin/scenarios', wrap(() => ({ data: ctx.scenarios.list(), outcomes: { payment: PAYMENT_OUTCOMES, payout: PAYOUT_OUTCOMES, refund: REFUND_OUTCOMES, validation: VALIDATION_OUTCOMES, vrs: VRS_OUTCOMES }, cheatSheet: cheatSheet() })));
  app.post('/_admin/scenarios', wrap((req) => {
    try {
      return ctx.scenarios.add(body(req));
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
  }));
  app.delete('/_admin/scenarios', wrap(() => {
    ctx.scenarios.clear();
    return { ok: true };
  }));
  app.delete('/_admin/scenarios/:id', wrap((req) => ({ ok: ctx.scenarios.remove(params(req).id) })));

  app.get('/_admin/clock', wrap(() => ({ now: ctx.clock.now(), iso: new Date(ctx.clock.now()).toISOString(), offsetMs: ctx.clock.offsetMs(), jobs: ctx.jobs.list().slice(0, 200) })));
  app.get('/_admin/jobs', wrap(() => ({ data: ctx.jobs.list() })));
  app.post('/_admin/clock/advance', wrap(async (req) => {
    const b = body(req);
    const ms = b.ms !== undefined ? Number(b.ms) : str(b.duration) ? parseDuration(String(b.duration)) : Number.NaN;
    if (!Number.isFinite(ms) || ms <= 0) throw new HttpError(400, 'ms (positive number) or duration (e.g. 30s, 10m, 1d) is required');
    ctx.clock.advance(ms);
    await pump();
    return { now: ctx.clock.now(), iso: new Date(ctx.clock.now()).toISOString(), offsetMs: ctx.clock.offsetMs() };
  }));
  app.post('/_admin/clock/reset', wrap(() => {
    ctx.clock.reset();
    return { now: ctx.clock.now(), offsetMs: 0 };
  }));

  app.get('/_admin/settings', wrap(() => ctx.settings.get()));
  const updateSettings = wrap((req) => ctx.settings.update(body(req)));
  app.put('/_admin/settings', updateSettings);
  app.patch('/_admin/settings', updateSettings);

  app.get('/_admin/balances', wrap(() => ({ razorpayx: ctx.settings.balance('razorpayx'), cashfree_payouts: ctx.settings.balance('cashfree_payouts') })));
  app.post('/_admin/balances', wrap(async (req) => {
    const b = body(req);
    const account = str(b.account) ?? str(b.provider);
    if (account !== 'razorpayx' && account !== 'cashfree_payouts') throw new HttpError(400, 'account must be razorpayx or cashfree_payouts');
    const amount = Number(b.amountPaise ?? b.amount);
    if (!Number.isFinite(amount)) throw new HttpError(400, 'amountPaise is required');
    const acc = account as BalanceAccount;
    const balance = str(b.mode) === 'set' ? ctx.settings.setBalance(acc, amount) : ctx.settings.adjust(acc, amount);
    const released = acc === 'razorpayx' ? deps.razorpayx.processQueued() : deps.payouts.processQueued();
    await pump();
    return { account: acc, balance, released };
  }));

  app.post('/_admin/razorpay/virtual_accounts/:id/credit', wrap(async (req) => {
    const b = body(req);
    const out = deps.razorpay.creditVa(params(req).id, { amount: b.amount ?? b.amountPaise, mode: b.mode, payer: b.payer });
    await pump();
    return pub(out);
  }));
  app.post('/_admin/cashfree/va/:id/credit', wrap(async (req) => {
    const b = body(req);
    const out = deps.autocollect.credit(params(req).id, { ...b, amount: b.amount ?? b.amountPaise });
    await pump();
    return pub(out);
  }));
  app.post('/_admin/razorpay/settle', wrap(async () => {
    const s = deps.razorpay.settleNow();
    await pump();
    return s ? pub(s) : { message: 'nothing to settle' };
  }));

  const scenarioView = () => ({
    definitions: CHAOS_DEFS,
    active: ctx.chaos.list().map((e) => ({ id: e.id, ruleId: e.ruleId, target: e.target, params: e.params, remaining: e.remaining })),
    armed: ctx.scenarios.list(),
  });
  app.get('/_admin/scenario', wrap(() => scenarioView()));
  app.post('/_admin/scenario', wrap((req) => {
    const b = body(req);
    const items = Array.isArray(b.scenarios) ? (b.scenarios as unknown[]).map(obj) : [b];
    try {
      for (const item of items) {
        ctx.chaos.set({
          id: String(item.id ?? item.scenario ?? ''),
          target: str(item.target),
          params: obj(item.params),
          times: item.times !== undefined ? Number(item.times) : undefined,
        });
      }
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    return { ok: true, ...scenarioView() };
  }));
  app.delete('/_admin/scenario', wrap((req) => {
    const q = query(req);
    const removed = ctx.chaos.clear(str(q.id), str(q.target));
    if (!str(q.id)) ctx.scenarios.clear();
    return { ok: true, removed, ...scenarioView() };
  }));
  app.post('/_admin/clock', wrap(async (req) => {
    const b = body(req);
    if (b.reset === true) ctx.clock.reset();
    const ms = b.advanceMs !== undefined ? Number(b.advanceMs) : b.advance !== undefined ? Number(b.advance) * 1000 : Number.NaN;
    if (Number.isFinite(ms) && ms > 0) ctx.clock.advance(ms);
    await pump();
    return { now: ctx.clock.now(), iso: new Date(ctx.clock.now()).toISOString(), offsetMs: ctx.clock.offsetMs() };
  }));
  app.get('/_admin/snapshot', wrap(() => ({ service: 'payments', at: new Date().toISOString(), state: ctx.store.snapshot() })));
  const restore = wrap((req) => {
    const b = body(req);
    const state = obj(b.state);
    if (!Array.isArray(state.entities) && !Array.isArray(state.kv)) throw new HttpError(400, 'state with entities or kv is required');
    ctx.store.restoreSnapshot(state as unknown as Partial<ReturnType<typeof ctx.store.snapshot>>);
    ctx.clock.attach(ctx.store);
    return { ok: true, service: 'payments' };
  });
  app.post('/_admin/restore', restore);
  app.post('/_admin/snapshot', restore);

  app.post('/_admin/reset', wrap(() => {
    ctx.store.reset();
    ctx.scenarios.resetTransient();
    ctx.clock.reset();
    return { ok: true };
  }));
}

function statusOf(d: Json): string | null {
  for (const k of ['status', 'order_status', 'payment_status', 'refund_status', 'link_status', 'beneficiary_status', 'account_status']) {
    const v = d[k];
    if (typeof v === 'string') return v;
  }
  if (typeof d.valid === 'boolean') return d.valid ? 'VALID' : 'INVALID';
  return null;
}

function webhookSummary(w: { id: string; channel: string; event: string; eventId: string; status: string; attempts: number; dueAt: number; createdAt: number; deliveredAt?: number; lastStatus?: number; lastError?: string; faults: string[]; entityType?: string; entityId?: string; url: string; sourceId?: string; body: string; headers: Record<string, string>; history: unknown[] }): Json {
  return {
    id: w.id,
    channel: w.channel,
    event: w.event,
    eventId: w.eventId,
    status: w.status,
    attempts: w.attempts,
    dueAt: w.dueAt,
    createdAt: w.createdAt,
    deliveredAt: w.deliveredAt ?? null,
    lastStatus: w.lastStatus ?? null,
    lastError: w.lastError ?? null,
    faults: w.faults,
    entityType: w.entityType ?? null,
    entityId: w.entityId ?? null,
    url: w.url,
    sourceId: w.sourceId ?? null,
    body: w.body,
    headers: w.headers,
    history: w.history,
  };
}

function summarizeRequest(data: unknown): unknown {
  const r = obj(data);
  return { id: r.id, ts: r.ts, host: r.host, provider: r.provider, method: r.method, path: r.path, status: r.status, latencyMs: r.latencyMs, credential: r.credential, scenario: r.scenario };
}

function defaultPayload(ctx: Ctx, channel: string, type: string, id: string): unknown {
  const d = ctx.store.get(type, id);
  if (!d) throw new HttpError(404, `${type} ${id} not found`);
  if (channel === 'razorpay' || channel === 'razorpayx') {
    const key = RAZORPAY_KEYS[type] ?? type.replace(/^rzpx?_/, '');
    const out: Json = { [key]: d };
    if (type === 'rzp_payment' && d.order_id) {
      const o = ctx.store.get('rzp_order', String(d.order_id));
      if (o) out.order = o;
    }
    return out;
  }
  if (type === 'cf_order') {
    const p = ctx.store.find('cf_payment', (x) => x.order_id === id);
    return { order: { order_id: d.order_id, order_amount: d.order_amount, order_currency: d.order_currency, order_tags: d.order_tags ?? null }, payment: p ?? null, customer_details: d.customer_details };
  }
  if (type === 'cf_refund') return { refund: d };
  if (type === 'cf_va') return { vAccountId: d.vAccountId, amount: '1.00', utr: 'N000000000000' };
  return d;
}
