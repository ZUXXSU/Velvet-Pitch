import { Injectable } from '@nestjs/common';
import type { CreatorTier, Lookups } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CacheService } from '../../../infra/cache/cache.service.js';

const CACHE_KEY = 'lookups:v1';

@Injectable()
export class LookupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  get(): Promise<Lookups> {
    return this.cache.wrap(CACHE_KEY, 3600, async () => {
      const [categories, tiers, languages, cities] = await Promise.all([
        this.prisma.category.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { label: 'asc' }] }),
        this.prisma.tier.findMany({ orderBy: { position: 'asc' } }),
        this.prisma.language.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { label: 'asc' }] }),
        this.prisma.city.findMany({ where: { active: true }, orderBy: [{ tier: 'asc' }, { name: 'asc' }] }),
      ]);
      return {
        categories: categories.map((c) => ({ key: c.key, label: c.label, emoji: c.emoji })),
        tiers: tiers.map((t) => ({ key: t.key as CreatorTier, label: t.label, minFollowers: t.minFollowers, maxFollowers: t.maxFollowers })),
        languages: languages.map((l) => ({ code: l.code, label: l.label })),
        cities: cities.map((c) => ({ id: c.id, name: c.name, state: c.state, tier: c.tier })),
      };
    });
  }

  async invalidate(): Promise<void> {
    await this.cache.del(CACHE_KEY);
  }
}
