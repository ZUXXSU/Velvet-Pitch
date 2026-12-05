import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { SITE_INFO_DEFAULTS, type SiteInfo, type SiteInfoUpdate } from './site-info.schemas.js';

const KEY = 'default';
const CACHE_INFO = 'site-info:data';
const CACHE_STATS = 'site-info:stats';

@Injectable()
export class SiteInfoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  private merge(base: SiteInfo, patch: Partial<Record<keyof SiteInfo, unknown>>): SiteInfo {
    const out = structuredClone(base) as Record<string, Record<string, unknown>>;
    for (const [group, values] of Object.entries(patch)) {
      if (!(group in out) || !values || typeof values !== 'object') continue;
      for (const [field, value] of Object.entries(values as Record<string, unknown>)) {
        if (field in out[group]! && value !== undefined) out[group]![field] = value;
      }
    }
    return out as unknown as SiteInfo;
  }

  async get(): Promise<SiteInfo> {
    const row = await this.prisma.siteInfo.upsert({ where: { key: KEY }, create: { key: KEY, data: SITE_INFO_DEFAULTS as unknown as Prisma.InputJsonValue }, update: {} });
    return this.merge(SITE_INFO_DEFAULTS, (row.data ?? {}) as Partial<Record<keyof SiteInfo, unknown>>);
  }

  async update(patch: SiteInfoUpdate, actorId: string): Promise<{ before: SiteInfo; after: SiteInfo }> {
    const before = await this.get();
    const after = this.merge(before, patch);
    await this.prisma.siteInfo.update({ where: { key: KEY }, data: { data: after as unknown as Prisma.InputJsonValue, updatedById: actorId } });
    await this.cache.del(CACHE_INFO);
    return { before, after };
  }

  private async stats() {
    const [creators, brands, campaigns, paid] = await Promise.all([
      this.prisma.creator.count({ where: { deletedAt: null } }),
      this.prisma.brand.count({ where: { deletedAt: null } }),
      this.prisma.campaign.count({ where: { deletedAt: null, status: { not: 'draft' } } }),
      this.prisma.payout.aggregate({ where: { status: 'paid' }, _sum: { netPaise: true } }),
    ]);
    return { creators, brands, campaigns, paidOutInr: Math.floor(Number(paid._sum.netPaise ?? 0n) / 100) };
  }

  async publicView() {
    const [info, stats] = await Promise.all([this.cache.wrap(CACHE_INFO, 60, () => this.get()), this.cache.wrap(CACHE_STATS, 60, () => this.stats())]);
    return { ...info, stats };
  }
}
