import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { PushService, type PushMessage, type PushResult } from '../../infra/push/push.service.js';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { QueueService } from '../../infra/queue/queue.service.js';
import { ApnsProvider, FcmProvider, LogProvider, WebPushProvider, type DeviceTarget, type PushProvider } from './push.providers.js';
import { ConfigService } from '../../config/config.service.js';

export const PUSH_CATEGORIES = ['applications', 'messages', 'social', 'matches', 'money', 'marketing'] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];
export const DEFERRED_JOB = 'push-deferred';

const TYPE_CATEGORY: Record<string, string> = {
  shortlisted: 'applications',
  rejected: 'applications',
  applicant: 'applications',
  new_campaign: 'applications',
  payout: 'money',
  credits: 'money',
  invoice: 'money',
  kyc: 'money',
  social: 'social',
};

export function categoryOf(type: string | undefined, data: Record<string, string> = {}): string {
  if (data.category) return data.category;
  if (type === 'social') {
    if (data.kind === 'message' || data.kind === 'chat') return 'messages';
    if (data.kind === 'match') return 'matches';
  }
  return TYPE_CATEGORY[type ?? ''] ?? 'system';
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function quietDelayMs(start: string, end: string, timezone: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const m = minutes(parts);
  const s = minutes(start);
  const e = minutes(end);
  if (s === e) return 0;
  const inside = s < e ? m >= s && m < e : m >= s || m < e;
  return inside ? (((e - m + 1440) % 1440) || 1440) * 60_000 : 0;
}

type PrefRow = { enabled: boolean; categories: unknown; quietEnabled: boolean; quietStart: string; quietEnd: string; timezone: string; updatedAt: Date };

export interface PreferencesInput {
  enabled?: boolean;
  categories?: Partial<Record<PushCategory, boolean>>;
  quietHours?: Partial<{ enabled: boolean; start: string; end: string; timezone: string }>;
}

@Injectable()
export class PushCenterService implements OnModuleInit {
  private readonly logger = new Logger(PushCenterService.name);
  private readonly providers: Record<string, PushProvider>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly registry: JobRegistry,
    private readonly queue: QueueService,
    private readonly config: ConfigService,
    apns: ApnsProvider,
    fcm: FcmProvider,
    webpush: WebPushProvider,
    private readonly log: LogProvider,
  ) {
    this.providers = { apns, fcm, webpush };
  }

  onModuleInit(): void {
    this.push.setDelegate((userId, msg) => this.dispatch(userId, msg));
    this.registry.register<{ userId: string; msg: PushMessage }>('notify', DEFERRED_JOB, (d) => this.dispatch(d.userId, d.msg, { skipQuiet: true }));
  }

  providerStatus() {
    const providers = { apns: this.providers.apns!.configured(), fcm: this.providers.fcm!.configured(), webpush: this.providers.webpush!.configured() };
    return { mode: Object.values(providers).some(Boolean) ? ('live' as const) : ('log' as const), providers };
  }

  pushConfig() {
    return { ...this.providerStatus(), vapidPublicKey: this.config.get('VAPID_PUBLIC_KEY') ?? null };
  }

  private toPrefs(row: PrefRow | null) {
    const cats = (row?.categories ?? {}) as Record<string, boolean>;
    return {
      enabled: row?.enabled ?? true,
      categories: Object.fromEntries(PUSH_CATEGORIES.map((c) => [c, cats[c] !== false])) as Record<PushCategory, boolean>,
      quietHours: { enabled: row?.quietEnabled ?? false, start: row?.quietStart ?? '22:00', end: row?.quietEnd ?? '08:00', timezone: row?.timezone ?? 'Asia/Kolkata' },
      updatedAt: (row?.updatedAt ?? new Date(0)).toISOString(),
    };
  }

  async preferences(userId: string) {
    return this.toPrefs(await this.prisma.pushPreference.findUnique({ where: { userId } }));
  }

  async updatePreferences(userId: string, body: PreferencesInput) {
    const cur = await this.preferences(userId);
    const categories = { ...cur.categories, ...(body.categories ?? {}) };
    const q = { ...cur.quietHours, ...(body.quietHours ?? {}) };
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: q.timezone });
    } catch {
      throw AppError.badRequest('VALIDATION_FAILED', 'Unknown timezone');
    }
    const data = { enabled: body.enabled ?? cur.enabled, categories, quietEnabled: q.enabled, quietStart: q.start, quietEnd: q.end, timezone: q.timezone };
    const row = await this.prisma.pushPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return this.toPrefs(row);
  }

  async register(userId: string, body: { provider: 'apns' | 'fcm' | 'webpush'; platform: 'ios' | 'android' | 'web'; token?: string; subscription?: { endpoint: string; keys: { p256dh: string; auth: string } }; appVersion?: string; locale?: string }) {
    const token = body.provider === 'webpush' ? body.subscription?.endpoint : body.token;
    if (!token) throw AppError.badRequest('VALIDATION_FAILED', body.provider === 'webpush' ? 'subscription is required' : 'token is required');
    const data = {
      userId,
      provider: body.provider,
      platform: body.platform,
      p256dh: body.subscription?.keys.p256dh ?? null,
      auth: body.subscription?.keys.auth ?? null,
      appVersion: body.appVersion ?? null,
      locale: body.locale ?? null,
      lastSeenAt: new Date(),
      invalidAt: null,
    };
    const row = await this.prisma.pushDevice.upsert({ where: { token }, create: { token, ...data }, update: data });
    return this.deviceDto(row);
  }

  private deviceDto(d: { id: string; provider: string; platform: string; lastSeenAt: Date; createdAt: Date }) {
    const os = d.platform === 'ios' ? 'iPhone · iOS' : d.platform === 'android' ? 'Android phone' : 'Web browser';
    return { id: d.id, provider: d.provider, platform: d.platform, label: os, lastSeenAt: d.lastSeenAt.toISOString(), createdAt: d.createdAt.toISOString() };
  }

  async devices(userId: string) {
    const rows = await this.prisma.pushDevice.findMany({ where: { userId, invalidAt: null }, orderBy: { lastSeenAt: 'desc' } });
    return { data: rows.map((r) => this.deviceDto(r)) };
  }

  async removeDevice(userId: string, id: string) {
    const res = await this.prisma.pushDevice.deleteMany({ where: { id, userId } });
    if (!res.count) throw AppError.notFound('Device');
    return { removed: true };
  }

  async deliveries(userId: string, limit: number) {
    const rows = await this.prisma.pushDelivery.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: limit });
    return { data: rows.map((r) => ({ id: r.id, notificationId: r.notificationId, category: r.category, provider: r.provider, status: r.status, title: r.title, createdAt: r.createdAt.toISOString() })) };
  }

  async test(userId: string) {
    const devices = await this.targets(userId);
    const msg: PushMessage = { title: 'Velvet Pitch test', body: 'Push notifications are working on this device.', deepLink: '/notifications', data: { category: 'system', type: 'system' } };
    const deliveries: { deviceId: string | null; provider: string; status: string }[] = [];
    for (const d of devices) deliveries.push({ deviceId: d.id, ...(await this.deliverOne(userId, d, msg, 'system')) });
    if (!devices.length) await this.record(userId, msg, 'system', 'none', 'no_device', null);
    return { deliveries };
  }

  private async targets(userId: string): Promise<(DeviceTarget & { id: string | null })[]> {
    const [devices, legacy] = await Promise.all([
      this.prisma.pushDevice.findMany({ where: { userId, invalidAt: null } }),
      this.prisma.deviceToken.findMany({ where: { userId, invalidAt: null }, select: { token: true } }),
    ]);
    const known = new Set(devices.map((d) => d.token));
    return [
      ...devices.map((d) => ({ id: d.id, provider: d.provider, token: d.token, p256dh: d.p256dh, auth: d.auth })),
      ...legacy.filter((l) => !known.has(l.token)).map((l) => ({ id: null, provider: 'fcm', token: l.token })),
    ];
  }

  private async record(userId: string, msg: PushMessage, category: string, provider: string, status: string, deviceId: string | null, error?: string) {
    await this.prisma.pushDelivery
      .create({ data: { userId, notificationId: msg.data?.notificationId ?? null, deviceId, category, provider, status, title: msg.title.slice(0, 200), error: error ?? null } })
      .catch((e: unknown) => this.logger.error(`delivery log failed: ${(e as Error).message}`));
  }

  private async deliverOne(userId: string, d: DeviceTarget & { id: string | null }, msg: PushMessage, category: string): Promise<{ provider: string; status: string }> {
    const real = this.providers[d.provider];
    const provider = real && real.configured() ? real : this.log;
    let outcome: 'ok' | 'invalid' | 'error';
    try {
      outcome = await provider.send(d, msg);
    } catch (err) {
      outcome = 'error';
      this.logger.warn(`${provider.name} send threw: ${(err as Error).message}`);
    }
    const status = outcome === 'ok' ? (provider === this.log ? 'logged' : 'sent') : outcome;
    if (outcome === 'invalid') {
      if (d.id) await this.prisma.pushDevice.update({ where: { id: d.id }, data: { invalidAt: new Date() } }).catch(() => undefined);
      else await this.prisma.deviceToken.deleteMany({ where: { token: d.token } }).catch(() => undefined);
    }
    await this.record(userId, msg, category, provider === this.log ? `log:${d.provider}` : provider.name, status, d.id);
    return { provider: provider.name, status };
  }

  async dispatch(userId: string, msg: PushMessage, opts: { skipQuiet?: boolean } = {}): Promise<PushResult> {
    const data = msg.data ?? {};
    const category = categoryOf(data.type, data);
    const prefs = await this.preferences(userId);
    let allowed = prefs.enabled && (category === 'system' || prefs.categories[category as PushCategory] !== false);
    if (allowed && category === 'marketing') {
      const s = await this.prisma.userSetting.findUnique({ where: { userId }, select: { data: true } });
      if ((s?.data as { marketingPush?: boolean } | null)?.marketingPush === false) allowed = false;
    }
    if (!allowed) {
      await this.record(userId, msg, category, 'none', 'suppressed', null);
      return { sent: 0, invalidTokens: [] };
    }
    if (!opts.skipQuiet && prefs.quietHours.enabled) {
      const delay = quietDelayMs(prefs.quietHours.start, prefs.quietHours.end, prefs.quietHours.timezone);
      if (delay > 0) {
        await this.record(userId, msg, category, 'none', 'deferred', null);
        await this.queue.enqueue('notify', DEFERRED_JOB, { userId, msg }, { delay, jobId: `push-deferred-${data.notificationId ?? Date.now()}` });
        return { sent: 0, invalidTokens: [] };
      }
    }
    const devices = await this.targets(userId);
    if (!devices.length) {
      await this.record(userId, msg, category, 'none', 'no_device', null);
      return { sent: 0, invalidTokens: [] };
    }
    let sent = 0;
    const invalidTokens: string[] = [];
    for (const d of devices) {
      const r = await this.deliverOne(userId, d, msg, category);
      if (r.status === 'sent' || r.status === 'logged') sent++;
      if (r.status === 'invalid') invalidTokens.push(d.token);
    }
    return { sent, invalidTokens };
  }

  async adminOverview() {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const [devices, deliveries, prefs] = await Promise.all([
      this.prisma.pushDevice.groupBy({ by: ['provider', 'platform'], where: { invalidAt: null }, _count: { _all: true } }),
      this.prisma.pushDelivery.groupBy({ by: ['status'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.pushPreference.findMany({ select: { categories: true } }),
    ]);
    const optOuts = Object.fromEntries(PUSH_CATEGORIES.map((c) => [c, prefs.filter((p) => (p.categories as Record<string, boolean>)[c] === false).length]));
    return {
      ...this.providerStatus(),
      devices: devices.map((d) => ({ provider: d.provider, platform: d.platform, count: d._count._all })),
      deliveries7d: deliveries.map((d) => ({ status: d.status, count: d._count._all })),
      optOuts,
    };
  }
}
