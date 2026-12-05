import { EventEmitter } from 'node:events';

export interface ConsoleEvent {
  seq: number;
  id?: number | string;
  ts: number;
  receivedAt: number;
  service: string;
  type: string;
  upstream?: string;
  method?: string;
  path?: string;
  status?: number;
  ms?: number;
  phone?: string;
  email?: string;
  token?: string;
  summary?: string;
  requestId?: string;
  otp?: string;
  reqBody?: unknown;
  resBody?: unknown;
  data?: unknown;
}

export interface OtpEntry {
  to: string;
  channel: 'phone' | 'email';
  otp: string;
  service: string;
  at: number;
  summary?: string;
}

export interface EventQuery {
  limit?: number;
  service?: string;
  type?: string;
  q?: string;
  since?: number;
}

const SECRET_KEY = /^(authkey|apikey|api_key|authorization|client_secret|password|secret|x-api-key|x-client-secret|key_secret|private_key)$/i;
const OTP_RE = /\b(\d{4,8})\b/;
const MAX_BODY = 16 * 1024;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) && typeof v === 'string' && v ? '••••' : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

function clip(value: unknown): unknown {
  if (value === undefined) return undefined;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (text === undefined) return undefined;
  if (text.length <= MAX_BODY) return value;
  return `${text.slice(0, MAX_BODY)}… (${text.length - MAX_BODY} more bytes)`;
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function findOtp(e: ConsoleEvent): string | undefined {
  const explicit = str(e.otp) ?? str(rec(e.data).otp) ?? str(rec(e.reqBody).otp) ?? str(rec(e.resBody).otp);
  if (explicit && /^\d{4,8}$/.test(explicit)) return explicit;
  if (!e.phone && !e.email) return undefined;
  const texts = [e.summary, str(rec(e.data).body), str(rec(e.data).text), str(rec(e.data).snippet)];
  for (const t of texts) {
    if (!t) continue;
    const m = OTP_RE.exec(t);
    if (m) return m[1];
  }
  return undefined;
}

export class EventStore extends EventEmitter {
  private seq = 0;
  private items: ConsoleEvent[] = [];
  private readonly otps = new Map<string, OtpEntry>();
  private readonly capacity: number;

  constructor(capacity: number) {
    super();
    this.capacity = capacity;
    this.setMaxListeners(0);
  }

  add(raw: unknown): ConsoleEvent {
    const r = rec(raw);
    const now = Date.now();
    const ts = typeof r.ts === 'number' ? r.ts : typeof r.ts === 'string' && !Number.isNaN(Date.parse(r.ts)) ? Date.parse(r.ts) : now;
    const event: ConsoleEvent = {
      seq: ++this.seq,
      id: typeof r.id === 'number' || typeof r.id === 'string' ? r.id : undefined,
      ts,
      receivedAt: now,
      service: str(r.service) ?? 'unknown',
      type: str(r.type) ?? 'event',
      upstream: str(r.upstream),
      method: str(r.method),
      path: str(r.path),
      status: typeof r.status === 'number' ? r.status : undefined,
      ms: typeof r.ms === 'number' ? r.ms : undefined,
      phone: str(r.phone),
      email: str(r.email),
      token: str(r.token),
      summary: str(r.summary),
      requestId: str(r.requestId),
      otp: str(r.otp),
      reqBody: clip(redact(r.reqBody)),
      resBody: clip(redact(r.resBody)),
      data: clip(redact(r.data)),
    };
    const otp = findOtp(event);
    if (otp) {
      event.otp = otp;
      const to = event.phone ?? event.email;
      if (to) this.otps.set(to, { to, channel: event.phone ? 'phone' : 'email', otp, service: event.service, at: event.ts, summary: event.summary });
    }
    this.items.push(event);
    if (this.items.length > this.capacity) this.items.splice(0, this.items.length - this.capacity);
    this.emit('event', event);
    return event;
  }

  list(q: EventQuery = {}): ConsoleEvent[] {
    const limit = Math.min(Math.max(q.limit ?? 500, 1), this.capacity);
    const needle = q.q?.toLowerCase();
    const out: ConsoleEvent[] = [];
    for (let i = this.items.length - 1; i >= 0 && out.length < limit; i--) {
      const e = this.items[i];
      if (q.since !== undefined && e.seq <= q.since) break;
      if (q.service && e.service !== q.service) continue;
      if (q.type && e.type !== q.type) continue;
      if (needle) {
        const hay = [e.service, e.type, e.upstream, e.method, e.path, e.phone, e.email, e.token, e.summary, e.requestId].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(needle)) continue;
      }
      out.push(e);
    }
    return out.reverse();
  }

  latestOtps(to?: string): OtpEntry[] {
    const all = [...this.otps.values()].sort((a, b) => b.at - a.at);
    return to ? all.filter((o) => o.to === to || o.to.replace(/\D/g, '').endsWith(to.replace(/\D/g, ''))) : all;
  }

  stats(): { events: number; services: Record<string, number>; otps: number } {
    const services: Record<string, number> = {};
    for (const e of this.items) services[e.service] = (services[e.service] ?? 0) + 1;
    return { events: this.items.length, services, otps: this.otps.size };
  }

  clear(): void {
    this.items = [];
    this.otps.clear();
    this.emit('cleared');
  }
}

export function fromMailpit(body: unknown): Record<string, unknown> {
  const b = rec(body);
  const to = Array.isArray(b.To) ? (b.To as unknown[]).map(rec) : [];
  const from = rec(b.From);
  const subject = str(b.Subject) ?? '(no subject)';
  const snippet = str(b.Snippet) ?? '';
  return {
    service: 'mailpit',
    type: 'email',
    upstream: 'smtp',
    email: str(to[0]?.Address),
    summary: snippet ? `${subject} — ${snippet}` : subject,
    data: {
      id: str(b.ID),
      messageId: str(b.MessageID),
      from: str(from.Address),
      to: to.map((t) => str(t.Address)).filter(Boolean),
      subject,
      snippet,
      size: b.Size,
    },
  };
}
