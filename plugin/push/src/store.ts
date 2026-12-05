import { clock, RingBuffer, type StatefulService } from '@velvet-plugin/shared';

export type TokenState = 'active' | 'unregistered' | 'invalid' | 'quota' | 'unavailable' | 'mismatch';

export interface DeviceToken {
  token: string;
  label?: string;
  platform?: string;
  state: TokenState;
  createdAt: number;
}

export interface PushNotification {
  id: string;
  name: string;
  projectId: string;
  target: string;
  targetType: 'token' | 'topic' | 'condition';
  title?: string;
  body?: string;
  image?: string;
  data: Record<string, string>;
  android?: Record<string, unknown>;
  apns?: Record<string, unknown>;
  webpush?: Record<string, unknown>;
  fcmOptions?: Record<string, unknown>;
  collapseKey?: string;
  priority?: string;
  ttl?: string;
  createdAt: number;
  read: boolean;
  relay?: { ok: boolean; status?: number; name?: string; error?: string };
  raw: Record<string, unknown>;
}

export interface TargetSummary {
  target: string;
  targetType: PushNotification['targetType'];
  total: number;
  unread: number;
  last?: PushNotification;
  state?: TokenState;
  label?: string;
}

export const SEED_TOKENS: DeviceToken[] = [
  { token: 'local-device-1', label: 'Pixel 8 (creator)', platform: 'android', state: 'active', createdAt: 0 },
  { token: 'local-device-2', label: 'iPhone 15 (brand)', platform: 'ios', state: 'active', createdAt: 0 },
  { token: 'local-device-3', label: 'Chrome (web)', platform: 'web', state: 'active', createdAt: 0 },
];

export class PushStore implements StatefulService {
  private notifications: RingBuffer<PushNotification>;
  private tokens = new Map<string, DeviceToken>();

  constructor(private readonly capacity = 2000) {
    this.notifications = new RingBuffer(capacity);
    this.seed();
  }

  private seed(): void {
    for (const t of SEED_TOKENS) this.tokens.set(t.token, { ...t, createdAt: clock.now() });
  }

  add(n: PushNotification): PushNotification {
    this.notifications.push(n);
    if (n.targetType === 'token' && !this.tokens.has(n.target)) this.tokens.set(n.target, { token: n.target, state: 'active', createdAt: n.createdAt });
    return n;
  }

  list(filter: { token?: string; topic?: string; since?: number } = {}): PushNotification[] {
    return this.notifications
      .filter(
        (n) =>
          (!filter.token || (n.targetType === 'token' && n.target === filter.token)) &&
          (!filter.topic || (n.targetType === 'topic' && n.target === filter.topic)) &&
          (!filter.since || n.createdAt >= filter.since),
      )
      .reverse();
  }

  thread(target: string): PushNotification[] {
    return this.notifications.filter((n) => n.target === target).reverse();
  }

  markRead(target: string): void {
    for (const n of this.notifications.all()) if (n.target === target) n.read = true;
  }

  targets(): TargetSummary[] {
    const map = new Map<string, TargetSummary>();
    for (const t of this.tokens.values()) map.set(t.token, { target: t.token, targetType: 'token', total: 0, unread: 0, state: t.state, label: t.label });
    for (const n of this.notifications.all()) {
      const s = map.get(n.target) ?? { target: n.target, targetType: n.targetType, total: 0, unread: 0 };
      s.total += 1;
      if (!n.read) s.unread += 1;
      s.last = n;
      map.set(n.target, s);
    }
    return [...map.values()].sort((a, b) => (b.last?.createdAt ?? 0) - (a.last?.createdAt ?? 0));
  }

  token(token: string): DeviceToken | undefined {
    return this.tokens.get(token);
  }

  allTokens(): DeviceToken[] {
    return [...this.tokens.values()];
  }

  upsertToken(token: string, patch: Partial<Omit<DeviceToken, 'token'>>): DeviceToken {
    const existing = this.tokens.get(token) ?? { token, state: 'active' as TokenState, createdAt: clock.now() };
    const next = { ...existing, ...patch, token };
    this.tokens.set(token, next);
    return next;
  }

  removeToken(token: string): boolean {
    return this.tokens.delete(token);
  }

  clearNotifications(target?: string): number {
    const before = this.notifications.size;
    if (target) this.notifications.replace(this.notifications.filter((n) => n.target !== target));
    else this.notifications.clear();
    return before - this.notifications.size;
  }

  reset(): void {
    this.notifications.clear();
    this.tokens.clear();
    this.seed();
  }

  snapshot(): unknown {
    return { notifications: this.notifications.all(), tokens: this.allTokens() };
  }

  restore(data: unknown): void {
    const d = (data ?? {}) as { notifications?: PushNotification[]; tokens?: DeviceToken[] };
    this.notifications = new RingBuffer(this.capacity);
    for (const n of d.notifications ?? []) this.notifications.push(n);
    this.tokens = new Map((d.tokens ?? []).map((t) => [t.token, t]));
    if (!this.tokens.size) this.seed();
  }

  stats(): Record<string, unknown> {
    return { notifications: this.notifications.size, tokens: this.tokens.size };
  }
}
