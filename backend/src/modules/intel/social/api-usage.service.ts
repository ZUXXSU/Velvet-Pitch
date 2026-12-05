import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { IntelConfig } from '../intel.config.js';
import { startOfDayInTz, toJson } from '../lib/http.js';
import { backoffMsFor, type UsageReading } from '../lib/rate-limit.js';

export type QuotaProvider = 'instagram' | 'youtube' | 'facebook';

export class QuotaPausedError extends Error {
  constructor(
    readonly provider: QuotaProvider,
    readonly scope: string,
    readonly until: Date,
  ) {
    super(`${provider} quota paused for ${scope} until ${until.toISOString()}`);
    this.name = 'QuotaPausedError';
  }
}

const PT = 'America/Los_Angeles';
const CACHE_MS = 15_000;

@Injectable()
export class ApiUsageService {
  private readonly logger = new Logger(ApiUsageService.name);
  private readonly pauseCache = new Map<string, { until: Date | null; at: number }>();
  private ytUnitsCache: { windowStart: number; units: number; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: IntelConfig,
  ) {}

  async log(provider: QuotaProvider, endpoint: string, accountRef: string | null, units: number, statusCode: number | null): Promise<void> {
    try {
      await this.prisma.apiUsage.create({ data: { provider, endpoint, accountRef, units, statusCode } });
      if (provider === 'youtube' && this.ytUnitsCache) this.ytUnitsCache.units += units;
    } catch (err) {
      this.logger.warn(`api_usage log failed: ${(err as Error).message}`);
    }
  }

  youtubeWindowStart(now = new Date()): Date {
    return startOfDayInTz(now, PT);
  }

  nextYoutubeReset(now = new Date()): Date {
    const start = this.youtubeWindowStart(now);

    return this.youtubeWindowStart(new Date(start.getTime() + 25 * 3_600_000));
  }

  async youtubeUnitsUsed(now = new Date()): Promise<number> {
    const windowStart = this.youtubeWindowStart(now).getTime();
    if (this.ytUnitsCache && this.ytUnitsCache.windowStart === windowStart && Date.now() - this.ytUnitsCache.at < CACHE_MS) {
      return this.ytUnitsCache.units;
    }
    const agg = await this.prisma.apiUsage.aggregate({
      where: { provider: 'youtube', at: { gte: new Date(windowStart) } },
      _sum: { units: true },
    });
    const units = agg._sum.units ?? 0;
    this.ytUnitsCache = { windowStart, units, at: Date.now() };
    return units;
  }

  async assertYoutubeBudget(units: number): Promise<void> {
    const paused = await this.pausedUntil('youtube', 'project');
    if (paused) throw new QuotaPausedError('youtube', 'project', paused);
    const used = await this.youtubeUnitsUsed();
    if (used + units > this.config.youtubeDailyQuota) {
      const until = this.nextYoutubeReset();
      await this.pause('youtube', 'project', until, 'daily budget reached');
      throw new QuotaPausedError('youtube', 'project', until);
    }
  }

  async pauseYoutubeUntilReset(reason: string): Promise<Date> {
    const until = this.nextYoutubeReset();
    await this.pause('youtube', 'project', until, reason);
    return until;
  }

  async pausedUntil(provider: QuotaProvider, scope: string): Promise<Date | null> {
    const key = `${provider}|${scope}`;
    const cached = this.pauseCache.get(key);
    const now = Date.now();
    if (cached && now - cached.at < CACHE_MS) return cached.until && cached.until.getTime() > now ? cached.until : null;
    const row = await this.prisma.apiQuotaState.findUnique({ where: { provider_scope: { provider, scope } } });
    const until = row?.pausedUntil && row.pausedUntil.getTime() > now ? row.pausedUntil : null;
    this.pauseCache.set(key, { until, at: now });
    return until;
  }

  async assertNotPaused(provider: QuotaProvider, scope: string): Promise<void> {
    const until = await this.pausedUntil(provider, scope);
    if (until) throw new QuotaPausedError(provider, scope, until);
  }

  async pause(provider: QuotaProvider, scope: string, until: Date, reason: string, header?: unknown): Promise<void> {
    this.pauseCache.set(`${provider}|${scope}`, { until, at: Date.now() });
    await this.prisma.apiQuotaState.upsert({
      where: { provider_scope: { provider, scope } },
      create: { provider, scope, pausedUntil: until, reason, lastHeader: toJson(header ?? {}) },
      update: { pausedUntil: until, reason, lastHeader: toJson(header ?? {}) },
    });
    this.logger.warn(`${provider}/${scope} paused until ${until.toISOString()}: ${reason}`);
  }

  async recordMetaUsage(scope: string, reading: UsageReading | null, throttled: boolean, rawHeader?: string | null): Promise<Date | null> {
    const backoff = backoffMsFor(reading, throttled);
    if (backoff > 0) {
      const until = new Date(Date.now() + backoff);
      await this.pause('instagram', scope, until, throttled ? 'throttled' : `usage ${reading?.maxPct ?? 0}%`, { header: rawHeader ?? null });
      return until;
    }
    if (reading && reading.maxPct >= 50) {
      await this.prisma.apiQuotaState.upsert({
        where: { provider_scope: { provider: 'instagram', scope } },
        create: { provider: 'instagram', scope, maxUsagePct: Math.round(reading.maxPct), lastHeader: toJson({ header: rawHeader ?? null }) },
        update: { maxUsagePct: Math.round(reading.maxPct), lastHeader: toJson({ header: rawHeader ?? null }) },
      });
    }
    return null;
  }
}
