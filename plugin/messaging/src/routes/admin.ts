import { asRecord, asString, parseDuration, toE164, type FastifyInstance, type PluginContext } from '@velvet-plugin/shared';
import { transition } from '../delivery.js';
import type { MessageStatus, MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

function parseSince(v: unknown): number {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(v);
  if (Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
  const d = Date.parse(String(v));
  return Number.isFinite(d) ? d : 0;
}

export function registerMessagingAdmin(app: FastifyInstance, deps: Deps): void {
  const { ctx, store } = deps;

  app.get('/__admin/messages', async (req) => {
    const q = asRecord(req.query);
    const to = asString(q.to);
    return {
      items: store.list({
        to: to ? toE164(to) : undefined,
        since: parseSince(q.since),
        channel: asString(q.channel),
        provider: asString(q.provider),
      }),
    };
  });

  app.delete('/__admin/messages', async (req) => {
    const to = asString(asRecord(req.query).to);
    const removed = store.clearMessages(to ? toE164(to) : undefined);
    ctx.hub.publish({ type: 'reset', summary: `messages cleared (${removed})` });
    return { ok: true, removed };
  });

  app.get('/__admin/phones', async () => ({ items: store.phones().map((p) => ({ to: p.to, total: p.total, unread: p.unread, lastOtp: p.lastOtp, lastAt: p.last?.createdAt })) }));

  app.get('/__admin/otp/latest', async (req, reply) => {
    const q = asRecord(req.query);
    const raw = asString(q.to);
    if (!raw) return reply.status(400).send({ error: { message: 'to is required' } });
    const to = toE164(raw);
    const wait = parseDuration(q.wait, 0, 60_000);
    const msg = await store.waitForOtp(to, parseSince(q.since), wait);
    if (!msg || !msg.otp) return reply.status(404).send({ error: { message: `no OTP for ${to}` }, to });
    return { to, otp: msg.otp, channel: msg.channel, provider: msg.provider, at: new Date(msg.createdAt).toISOString(), ts: msg.createdAt, messageId: msg.id, status: msg.status };
  });

  app.post('/__admin/messages/:id/status', async (req, reply) => {
    const id = String(asRecord(req.params).id);
    const b = asRecord(req.body);
    const msg = store.get(id);
    if (!msg) return reply.status(404).send({ error: { message: 'message not found' } });
    const status = String(b.status ?? 'delivered') as MessageStatus;
    const code = asString(b.code);
    transition(ctx, store, msg, status, code ? { code, reason: asString(b.reason) ?? code } : undefined, b.dlr !== false);
    return { ok: true, message: store.get(id) };
  });

  app.post('/__admin/phones/:to/read', async (req) => {
    store.markRead(toE164(String(asRecord(req.params).to)));
    return { ok: true };
  });
}
