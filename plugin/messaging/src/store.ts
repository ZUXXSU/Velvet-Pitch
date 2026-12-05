import { clock, extractOtp, RingBuffer, type StatefulService } from '@velvet-plugin/shared';

export type Channel = 'sms' | 'whatsapp' | 'voice' | 'email';
export type Provider = 'msg91' | 'gupshup' | 'gupshup-enterprise' | 'meta' | 'resend';
export type MessageStatus = 'submitted' | 'sent' | 'delivered' | 'read' | 'failed' | 'rejected';

export interface MessageError {
  code: string | number;
  reason: string;
}

export interface Message {
  id: string;
  to: string;
  from?: string;
  channel: Channel;
  provider: Provider;
  kind: string;
  subject?: string;
  body: string;
  html?: string;
  otp?: string;
  templateId?: string;
  templateName?: string;
  dltEntityId?: string;
  dltTemplateId?: string;
  buttons?: string[];
  status: MessageStatus;
  statusHistory: { status: MessageStatus; at: number }[];
  error?: MessageError;
  createdAt: number;
  updatedAt: number;
  read: boolean;
  requestId?: string;
  externalId?: string;
  meta?: Record<string, unknown>;
}

export interface OtpSession {
  mobile: string;
  otp: string;
  requestId: string;
  templateId?: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  verified: boolean;
}

export interface PhoneSummary {
  to: string;
  total: number;
  unread: number;
  last?: Message;
  lastOtp?: string;
}

type Waiter = { to: string; since: number; resolve: (m: Message | undefined) => void; timer: NodeJS.Timeout };

export class MessagingStore implements StatefulService {
  private messages: RingBuffer<Message>;
  private otps = new Map<string, OtpSession>();
  private waiters: Waiter[] = [];

  constructor(private readonly capacity = 1000) {
    this.messages = new RingBuffer(capacity);
  }

  add(input: Omit<Message, 'statusHistory' | 'createdAt' | 'updatedAt' | 'read' | 'otp'> & { otp?: string }): Message {
    const now = clock.now();
    const msg: Message = {
      ...input,
      otp: input.otp ?? extractOtp(input.body) ?? extractOtp(input.subject),
      statusHistory: [{ status: input.status, at: now }],
      createdAt: now,
      updatedAt: now,
      read: false,
    };
    this.messages.push(msg);
    if (msg.otp) this.notify(msg);
    return msg;
  }

  get(id: string): Message | undefined {
    return this.messages.find((m) => m.id === id || m.externalId === id);
  }

  setStatus(id: string, status: MessageStatus, error?: MessageError): Message | undefined {
    const msg = this.get(id);
    if (!msg) return undefined;
    msg.status = status;
    msg.updatedAt = clock.now();
    msg.statusHistory.push({ status, at: msg.updatedAt });
    if (error) msg.error = error;
    return msg;
  }

  list(filter: { to?: string; since?: number; channel?: string; provider?: string } = {}): Message[] {
    return this.messages
      .filter(
        (m) =>
          (!filter.to || m.to === filter.to) &&
          (!filter.since || m.createdAt >= filter.since) &&
          (!filter.channel || m.channel === filter.channel) &&
          (!filter.provider || m.provider === filter.provider),
      )
      .reverse();
  }

  thread(to: string): Message[] {
    return this.messages.filter((m) => m.to === to);
  }

  phones(): PhoneSummary[] {
    const map = new Map<string, PhoneSummary>();
    for (const m of this.messages.all()) {
      const s = map.get(m.to) ?? { to: m.to, total: 0, unread: 0 };
      s.total += 1;
      if (!m.read) s.unread += 1;
      s.last = m;
      if (m.otp) s.lastOtp = m.otp;
      map.set(m.to, s);
    }
    return [...map.values()].sort((a, b) => (b.last?.createdAt ?? 0) - (a.last?.createdAt ?? 0));
  }

  markRead(to: string): void {
    for (const m of this.messages.all()) if (m.to === to) m.read = true;
  }

  latestOtp(to: string, since = 0): Message | undefined {
    return this.messages.find((m) => m.to === to && !!m.otp && m.createdAt >= since && m.status !== 'rejected');
  }

  waitForOtp(to: string, since: number, timeoutMs: number): Promise<Message | undefined> {
    const existing = this.latestOtp(to, since);
    if (existing || timeoutMs <= 0) return Promise.resolve(existing);
    return new Promise((resolve) => {
      const waiter: Waiter = {
        to,
        since,
        resolve,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          resolve(undefined);
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  private notify(msg: Message): void {
    const hit = this.waiters.filter((w) => w.to === msg.to && msg.createdAt >= w.since);
    if (!hit.length) return;
    this.waiters = this.waiters.filter((w) => !hit.includes(w));
    for (const w of hit) {
      clearTimeout(w.timer);
      w.resolve(msg);
    }
  }

  putOtp(session: OtpSession): void {
    this.otps.set(session.mobile, session);
  }

  getOtp(mobile: string): OtpSession | undefined {
    return this.otps.get(mobile);
  }

  clearMessages(to?: string): number {
    const before = this.messages.size;
    if (to) this.messages.replace(this.messages.filter((m) => m.to !== to));
    else this.messages.clear();
    return before - this.messages.size;
  }

  reset(): void {
    this.messages.clear();
    this.otps.clear();
    for (const w of this.waiters) {
      clearTimeout(w.timer);
      w.resolve(undefined);
    }
    this.waiters = [];
  }

  snapshot(): unknown {
    return { messages: this.messages.all(), otps: [...this.otps.values()] };
  }

  restore(data: unknown): void {
    const d = (data ?? {}) as { messages?: Message[]; otps?: OtpSession[] };
    this.messages = new RingBuffer(this.capacity);
    for (const m of d.messages ?? []) this.messages.push(m);
    this.otps = new Map((d.otps ?? []).map((o) => [o.mobile, o]));
  }

  stats(): Record<string, unknown> {
    return { messages: this.messages.size, phones: this.phones().length, otpSessions: this.otps.size };
  }
}
