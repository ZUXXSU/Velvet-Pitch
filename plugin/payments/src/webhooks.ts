import { randomUUID } from 'node:crypto';
import type { Clock } from './clock.js';
import type { Config, WebhookChannel } from './config.js';
import { bus } from './events.js';
import type { Store, WebhookRow } from './store.js';
import { cfJson, clone, hmacBase64, hmacHex, istIso, pub, rid, toJson, unix, type Json } from './util.js';
import type { SettingsService } from './settings.js';

export type Fault = 'bad_signature' | 'stale_timestamp' | 'duplicate' | 'reorder' | 'drop' | 'delay' | 'suppress';
export const FAULTS: Fault[] = ['bad_signature', 'stale_timestamp', 'duplicate', 'reorder', 'drop', 'delay'];
export const CHANNELS: WebhookChannel[] = ['razorpay', 'razorpayx', 'cashfree', 'cashfree_payouts', 'kyc_cashfree', 'cashfree_autocollect'];

export interface FaultRule {
  id: string;
  channel?: string;
  event?: string;
  fault: Fault;
  times: number;
  remaining: number;
  delayMs?: number;
  createdAt: string;
}

export interface EmitOptions {
  delayMs?: number;
  extraDelayMs?: number;
  entityType?: string;
  entityId?: string;
  faults?: Fault[];
  suppress?: boolean;
}

type SignKind = 'razorpay' | 'cashfree' | 'form';

interface ChannelSpec {
  kind: SignKind;
  secret: string;
  version?: string;
}

const STALE_MS = 25 * 3600 * 1000;

export class Webhooks {
  private running = false;

  constructor(
    private readonly cfg: Config,
    private readonly store: Store,
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly log: (msg: string, err?: unknown) => void,
  ) {}

  spec(channel: string): ChannelSpec {
    const c = this.cfg.credentials;
    switch (channel) {
      case 'razorpay':
        return { kind: 'razorpay', secret: c.razorpay.webhookSecret };
      case 'razorpayx':
        return { kind: 'razorpay', secret: c.razorpayx.webhookSecret };
      case 'cashfree':
        return { kind: 'cashfree', secret: c.cashfreePg.webhookSecret, version: '2025-01-01' };
      case 'cashfree_payouts':
        return { kind: 'cashfree', secret: c.cashfreePayout.webhookSecret, version: '2024-01-01' };
      case 'kyc_cashfree':
        return { kind: 'cashfree', secret: c.cashfreeVerification.webhookSecret, version: '2024-12-01' };
      case 'cashfree_autocollect':
        return this.settings.get().autocollectFormat === 'json'
          ? { kind: 'cashfree', secret: c.cashfreePg.webhookSecret, version: '2025-01-01' }
          : { kind: 'form', secret: c.cashfreeAutoCollect.clientSecret };
      default:
        throw new Error(`unknown webhook channel ${channel}`);
    }
  }

  target(channel: string): string {
    const t = this.cfg.webhookTargets[channel as WebhookChannel];
    if (!t) throw new Error(`unknown webhook channel ${channel}`);
    return t;
  }

  razorpay(channel: 'razorpay' | 'razorpayx', event: string, entities: Record<string, Json>, opts: EmitOptions = {}): WebhookRow[] {
    const payload: Json = {};
    for (const [k, v] of Object.entries(entities)) payload[k] = { entity: pub(clone(v)) };
    const body = toJson({
      entity: 'event',
      account_id: this.cfg.accountId,
      event,
      contains: Object.keys(entities),
      payload,
      created_at: unix(this.clock.now()),
    });
    return this.enqueue(channel, event, body, 'application/json', opts);
  }

  cashfree(channel: 'cashfree' | 'cashfree_payouts' | 'kyc_cashfree' | 'cashfree_autocollect', type: string, data: Json, opts: EmitOptions = {}, envelope: Json = {}): WebhookRow[] {
    const body = cfJson({ data: pub(clone(data)), event_time: istIso(this.clock.now()), type, ...envelope });
    return this.enqueue(channel, type, body, 'application/json', opts);
  }

  form(channel: 'cashfree_autocollect', event: string, fields: Record<string, string>, opts: EmitOptions = {}): WebhookRow[] {
    if (this.spec(channel).kind === 'cashfree') {
      const data: Json = { ...fields };
      if (fields.reference_id !== undefined && data.referenceId === undefined) data.referenceId = fields.reference_id;
      return this.cashfree(channel, event, data, opts);
    }
    const body = new URLSearchParams({ event, ...fields }).toString();
    return this.enqueue(channel, event, body, 'application/x-www-form-urlencoded', opts);
  }

  custom(channel: string, event: string, payload: unknown, opts: EmitOptions = {}): WebhookRow[] {
    const spec = this.spec(channel);
    if (spec.kind === 'form') {
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(payload && typeof payload === 'object' ? (payload as Json) : {})) fields[k] = String(v ?? '');
      return this.form('cashfree_autocollect', event, fields, opts);
    }
    if (typeof payload === 'string') return this.enqueue(channel, event, payload, 'application/json', opts);
    const p = payload && typeof payload === 'object' ? (payload as Json) : {};
    if (spec.kind === 'razorpay') {
      if (p.entity === 'event') return this.enqueue(channel, event, toJson(p), 'application/json', opts);
      return this.razorpay(channel as 'razorpay' | 'razorpayx', event, p as Record<string, Json>, opts);
    }
    if (p.type && p.data) return this.enqueue(channel, event, cfJson(p), 'application/json', opts);
    return this.cashfree(channel as 'cashfree' | 'cashfree_payouts' | 'kyc_cashfree' | 'cashfree_autocollect', event, p, opts);
  }

  private sign(channel: string, body: string, eventId: string, faults: Fault[], realTs: number): { body: string; headers: Record<string, string> } {
    const spec = this.spec(channel);
    const bad = faults.includes('bad_signature');
    const secret = bad ? `${spec.secret}_tampered` : spec.secret;
    if (spec.kind === 'razorpay') {
      return {
        body,
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Razorpay-Webhook/v1',
          'x-razorpay-event-id': eventId,
          'x-razorpay-signature': hmacHex(secret, body),
        },
      };
    }
    if (spec.kind === 'cashfree') {
      const ts = String(faults.includes('stale_timestamp') ? realTs - STALE_MS : realTs);
      const dot = this.settings.get().cashfreeSignatureVariant === 'dot';
      return {
        body,
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Cashfree-Webhook/1.0',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': hmacBase64(secret, dot ? `${ts}.${body}` : `${ts}${body}`),
          'x-webhook-version': spec.version ?? '2025-01-01',
          'x-idempotency-key': eventId,
        },
      };
    }
    const params = new URLSearchParams(body);
    params.delete('signature');
    const keys = [...new Set([...params.keys()])].sort();
    const concatenated = keys.map((k) => params.get(k) ?? '').join('');
    params.set('signature', hmacBase64(secret, concatenated));
    return {
      body: params.toString(),
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Cashfree-Webhook/1.0' },
    };
  }

  private consumeFaults(channel: string, event: string): { faults: Fault[]; delayMs: number } {
    const rules = this.listFaults();
    const faults: Fault[] = [];
    let delayMs = 0;
    const next: FaultRule[] = [];
    for (const r of rules) {
      const hit = r.remaining > 0 && (!r.channel || r.channel === channel) && (!r.event || r.event === event);
      if (!hit) {
        next.push(r);
        continue;
      }
      faults.push(r.fault);
      if (r.fault === 'delay') delayMs += r.delayMs ?? 10_000;
      if (r.fault === 'reorder') delayMs += r.delayMs ?? 0;
      if (r.remaining > 1) next.push({ ...r, remaining: r.remaining - 1 });
    }
    if (faults.length > 0) this.saveFaults(next);
    return { faults, delayMs };
  }

  enqueue(channel: string, event: string, rawBody: string, contentType: string, opts: EmitOptions = {}): WebhookRow[] {
    const consumed = this.consumeFaults(channel, event);
    const faults = [...new Set([...(opts.faults ?? []), ...consumed.faults])];
    if (opts.suppress) faults.push('suppress');
    const eventId = this.spec(channel).kind === 'razorpay' ? rid('evt', 14) : randomUUID();
    const { body, headers } = this.sign(channel, rawBody, eventId, faults, Date.now());
    const now = this.clock.now();
    let due = now + (opts.delayMs ?? this.settings.get().webhookDelayMs) + (opts.extraDelayMs ?? 0) + consumed.delayMs;
    if (faults.includes('reorder')) due += this.settings.get().webhookDelayMs + 3000;
    const dropped = faults.includes('drop') || faults.includes('suppress');
    const row: WebhookRow = {
      id: rid('whk', 14),
      channel,
      url: this.target(channel),
      event,
      eventId,
      body,
      contentType: headers['content-type'] ?? contentType,
      headers,
      dueAt: due,
      attempts: 0,
      status: dropped ? 'dropped' : 'pending',
      history: [],
      faults,
      entityType: opts.entityType,
      entityId: opts.entityId,
      createdAt: now,
    };
    const out = [this.store.putWebhook(row)];
    if (faults.includes('duplicate') && !dropped) {
      out.push(this.store.putWebhook({ ...row, id: rid('whk', 14), dueAt: due + 400, history: [], faults: ['duplicate'], sourceId: row.id }));
    }
    return out;
  }

  redeliver(id: string, variant: string = 'same'): WebhookRow | undefined {
    const orig = this.store.getWebhook(id);
    if (!orig) return undefined;
    const now = this.clock.now();
    let body = orig.body;
    let headers = { ...orig.headers };
    const faults: Fault[] = [];
    if (variant === 'bad_signature' || variant === 'stale_timestamp' || variant === 'resign') {
      if (variant !== 'resign') faults.push(variant as Fault);
      const raw = orig.contentType.includes('x-www-form-urlencoded') ? stripSignature(orig.body) : orig.body;
      const signed = this.sign(orig.channel, raw, orig.eventId, faults, Date.now());
      body = signed.body;
      headers = signed.headers;
    }
    if (variant === 'duplicate') faults.push('duplicate');
    const row: WebhookRow = {
      ...orig,
      id: rid('whk', 14),
      body,
      headers,
      dueAt: now,
      attempts: 0,
      status: 'pending',
      history: [],
      faults: variant === 'same' ? ['redelivery'] : [...faults],
      createdAt: now,
      deliveredAt: undefined,
      lastStatus: undefined,
      lastError: undefined,
      sourceId: orig.id,
    };
    this.store.putWebhook(row);
    if (variant === 'duplicate') this.store.putWebhook({ ...row, id: rid('whk', 14), dueAt: now + 400 });
    return row;
  }

  release(id: string): WebhookRow | undefined {
    const w = this.store.getWebhook(id);
    if (!w) return undefined;
    if (w.status === 'dropped' || w.status === 'failed') {
      w.status = 'pending';
      w.dueAt = this.clock.now();
      this.store.putWebhook(w);
    }
    return w;
  }

  listFaults(): FaultRule[] {
    return this.store.kvGet<FaultRule[]>('webhook.faults') ?? [];
  }

  private saveFaults(list: FaultRule[]): void {
    this.store.kvSet('webhook.faults', list);
    bus.emit('scenario', { faults: list.length });
  }

  addFault(input: { channel?: string; provider?: string; event?: string; fault: string; times?: number; delayMs?: number }): FaultRule {
    const fault = input.fault as Fault;
    if (!FAULTS.includes(fault)) throw new Error(`fault must be one of ${FAULTS.join(', ')}`);
    const channel = input.channel ?? input.provider;
    if (channel && !CHANNELS.includes(channel as WebhookChannel)) throw new Error(`channel must be one of ${CHANNELS.join(', ')}`);
    const times = Math.max(1, Math.floor(Number(input.times ?? 1)) || 1);
    const rule: FaultRule = {
      id: rid('flt', 10),
      channel: channel || undefined,
      event: input.event || undefined,
      fault,
      times,
      remaining: times,
      delayMs: input.delayMs !== undefined && Number.isFinite(Number(input.delayMs)) ? Number(input.delayMs) : undefined,
      createdAt: new Date().toISOString(),
    };
    this.saveFaults([...this.listFaults(), rule]);
    return rule;
  }

  removeFault(id: string): boolean {
    const list = this.listFaults();
    const next = list.filter((f) => f.id !== id);
    if (next.length === list.length) return false;
    this.saveFaults(next);
    return true;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = this.store.dueWebhooks(this.clock.now());
      for (const w of due) await this.deliver(w);
    } finally {
      this.running = false;
    }
  }

  private async deliver(w: WebhookRow): Promise<void> {
    w.status = 'delivering';
    w.attempts += 1;
    this.store.putWebhook(w);
    const started = Date.now();
    const headers: Record<string, string> = { ...w.headers };
    if (this.spec(w.channel).kind === 'cashfree') headers['x-webhook-attempt'] = String(w.attempts);
    let status = 0;
    let response: string | undefined;
    let error: string | undefined;
    try {
      const res = await fetch(w.url, {
        method: 'POST',
        headers,
        body: w.body,
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      status = res.status;
      response = (await res.text()).slice(0, 2000);
    } catch (err) {
      error = (err as Error).message;
    }
    const ok = status >= 200 && status < 300;
    w.history.push({ at: Date.now(), virtualAt: this.clock.now(), status, latencyMs: Date.now() - started, response, error, attempt: w.attempts });
    w.lastStatus = status;
    w.lastError = error;
    if (ok) {
      w.status = 'delivered';
      w.deliveredAt = this.clock.now();
    } else if (w.attempts <= this.cfg.retryScheduleMs.length) {
      w.status = 'pending';
      w.dueAt = this.clock.now() + this.cfg.retryScheduleMs[w.attempts - 1];
    } else {
      w.status = 'failed';
      this.log(`webhook ${w.id} ${w.event} to ${w.url} failed after ${w.attempts} attempts`);
    }
    this.store.putWebhook(w);
  }
}

function stripSignature(body: string): string {
  const p = new URLSearchParams(body);
  p.delete('signature');
  return p.toString();
}
