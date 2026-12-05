import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { RedisService, type RedisClient } from '../../../infra/redis/redis.service.js';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { toJson } from '../domain/money-math.js';
import { CAPABILITIES, CAPABILITY_PROVIDERS, type Capability, type ProviderKey } from '../providers/provider.types.js';

export interface IntegrationSettingView {
  capability: Capability;
  enabled: boolean;
  primaryProvider: ProviderKey;
  fallbackProvider: ProviderKey | null;
  mode: ProviderMode;
  config: Record<string, unknown>;
  updatedById: string | null;
  updatedAt: string | null;
}

export const DEFAULT_INTEGRATIONS: Record<Capability, { primary: ProviderKey; fallback: ProviderKey | null }> = {
  brand_checkout: { primary: 'razorpay', fallback: 'cashfree' },
  payment_links: { primary: 'razorpay', fallback: 'cashfree' },
  virtual_accounts: { primary: 'razorpay', fallback: null },
  refunds: { primary: 'razorpay', fallback: null },
  payouts: { primary: 'razorpay', fallback: null },
  bank_verification: { primary: 'cashfree', fallback: 'razorpay' },
  kyc_pan: { primary: 'cashfree', fallback: null },
  kyc_gstin: { primary: 'cashfree', fallback: null },
  kyc_digilocker: { primary: 'cashfree', fallback: null },
};

const CACHE_KEY = 'money:integration_settings:v1';
const CHANNEL = 'money:integration_settings:invalidate';
const LOCAL_TTL_MS = 5_000;
const REDIS_TTL_SEC = 60;

@Injectable()
export class IntegrationSettingsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(IntegrationSettingsService.name);
  private local: { at: number; value: Map<Capability, IntegrationSettingView> } | null = null;
  private redis: RedisClient | null = null;
  private sub: RedisClient | null = null;
  private readonly cacheKey: string;
  private readonly channel: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {
    this.cacheKey = redisService.key(CACHE_KEY);
    this.channel = redisService.key(CHANNEL);
  }

  async onModuleInit(): Promise<void> {
    try {
      this.redis = this.redisService.client;
      this.sub = this.redisService.createConnection({ lazyConnect: true });
      if (this.sub.status === 'wait') await this.sub.connect();
      await this.sub.subscribe(this.channel);
      this.sub.on('message', () => {
        this.local = null;
      });
    } catch (err) {
      this.log.warn(`Redis unavailable for integration settings cache: ${(err as Error).message}`);
      this.sub = null;
    }
    await this.ensureDefaults().catch((err: unknown) => this.log.error(`Seeding integration defaults failed: ${(err as Error).message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.sub?.quit()]);
  }

  async ensureDefaults(): Promise<void> {
    const existing = await this.prisma.integrationSetting.findMany({ select: { capability: true } });
    const have = new Set(existing.map((e) => e.capability));
    const missing = CAPABILITIES.filter((c) => !have.has(c));
    if (!missing.length) return;
    await this.prisma.integrationSetting.createMany({
      data: missing.map((capability) => ({
        capability,
        enabled: true,
        primaryProvider: DEFAULT_INTEGRATIONS[capability].primary,
        fallbackProvider: DEFAULT_INTEGRATIONS[capability].fallback,
        mode: 'test' as const,
        config: toJson({}),
      })),
      skipDuplicates: true,
    });
    await this.invalidate();
  }

  async all(): Promise<Map<Capability, IntegrationSettingView>> {
    if (this.local && Date.now() - this.local.at < LOCAL_TTL_MS) return this.local.value;
    let rows: IntegrationSettingView[] | null = null;
    if (this.redis) {
      try {
        const cached = await this.redis.get(this.cacheKey);
        if (cached) rows = JSON.parse(cached) as IntegrationSettingView[];
      } catch {
        rows = null;
      }
    }
    if (!rows) {
      const db = await this.prisma.integrationSetting.findMany();
      rows = db.map((r) => ({
        capability: r.capability as Capability,
        enabled: r.enabled,
        primaryProvider: r.primaryProvider as ProviderKey,
        fallbackProvider: (r.fallbackProvider as ProviderKey | null) ?? null,
        mode: r.mode as ProviderMode,
        config: (r.config ?? {}) as Record<string, unknown>,
        updatedById: r.updatedById,
        updatedAt: r.updatedAt.toISOString(),
      }));
      if (this.redis) {
        await this.redis.set(this.cacheKey, JSON.stringify(rows), 'EX', REDIS_TTL_SEC).catch(() => undefined);
      }
    }
    const map = new Map<Capability, IntegrationSettingView>();
    for (const r of rows) map.set(r.capability, r);
    for (const c of CAPABILITIES) {
      if (!map.has(c)) {
        map.set(c, {
          capability: c,
          enabled: true,
          primaryProvider: DEFAULT_INTEGRATIONS[c].primary,
          fallbackProvider: DEFAULT_INTEGRATIONS[c].fallback,
          mode: 'test',
          config: {},
          updatedById: null,
          updatedAt: null,
        });
      }
    }
    this.local = { at: Date.now(), value: map };
    return map;
  }

  async get(capability: Capability): Promise<IntegrationSettingView> {
    const map = await this.all();
    return map.get(capability)!;
  }

  async update(
    capability: Capability,
    input: { enabled: boolean; primaryProvider: ProviderKey; fallbackProvider?: ProviderKey | null; mode: ProviderMode; config?: Record<string, unknown> },
    actorId: string,
  ): Promise<{ before: IntegrationSettingView; after: IntegrationSettingView }> {
    const allowed = CAPABILITY_PROVIDERS[capability];
    if (!allowed.includes(input.primaryProvider)) throw new RangeError(`${input.primaryProvider} does not support ${capability}`);
    if (input.fallbackProvider && !allowed.includes(input.fallbackProvider)) throw new RangeError(`${input.fallbackProvider} does not support ${capability}`);
    const before = await this.get(capability);
    const data = {
      enabled: input.enabled,
      primaryProvider: input.primaryProvider,
      fallbackProvider: input.fallbackProvider && input.fallbackProvider !== input.primaryProvider ? input.fallbackProvider : null,
      mode: input.mode,
      config: toJson(input.config ?? before.config ?? {}),
      updatedById: actorId,
    };
    await this.prisma.integrationSetting.upsert({ where: { capability }, create: { capability, ...data }, update: data });
    await this.invalidate();
    return { before, after: await this.get(capability) };
  }

  async invalidate(): Promise<void> {
    this.local = null;
    if (!this.redis) return;
    try {
      await this.redis.del(this.cacheKey);
      await this.redis.publish(this.channel, '1');
    } catch (err) {
      this.log.warn(`Integration cache invalidation failed: ${(err as Error).message}`);
    }
  }
}
