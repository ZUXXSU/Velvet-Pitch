import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../infra/prisma/prisma.service.js';

export interface CreatorSearchFilters {
  q?: string;
  category?: string;
  city?: string;
  minFollowers?: number;
  maxFollowers?: number;
  minEngagement?: number;
  tier?: string;
  verified?: 'true' | 'false';
  minPrice?: number;
  maxPrice?: number;
  gender?: 'female' | 'male';
  age?: string;
  language?: string;
  sort?: 'relevance' | 'followers' | 'engagement' | 'price_low' | 'price_high' | 'trust';
}

export interface CreatorSearchRow {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  category: string;
  tier: string;
  city: string | null;
  followers: number;
  engagementRate: number;
  verified: boolean;
  priceFromPaise: number | null;
  trustScore: number | null;
  languages: string[];
}

const TIERS = ['nano', 'micro', 'macro', 'mega', 'celebrity'];
const AGE_BANDS = ['13-17', '18-24', '25-34', '35-44', '45+'];

export const CREATOR_FILTER_KEYS = ['q', 'category', 'city', 'minFollowers', 'maxFollowers', 'minEngagement', 'tier', 'verified', 'minPrice', 'maxPrice', 'gender', 'age', 'language', 'sort'] as const;

export function creatorVisibleWhere(hideTest: boolean): Prisma.CreatorWhereInput {
  return {
    status: 'active',
    deletedAt: null,
    terminatedAt: null,
    NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } },
    ...(hideTest ? { isTest: false } : {}),
  };
}

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function normalizeCreatorFilters(raw: Record<string, unknown>): CreatorSearchFilters {
  const s = (k: string) => (typeof raw[k] === 'string' && (raw[k] as string).trim() ? (raw[k] as string).trim().slice(0, 80) : undefined);
  const gender = s('gender');
  const age = s('age');
  const sort = s('sort');
  const verified = s('verified');
  return {
    q: s('q'),
    category: s('category'),
    city: s('city'),
    minFollowers: num(raw.minFollowers),
    maxFollowers: num(raw.maxFollowers),
    minEngagement: num(raw.minEngagement),
    tier: s('tier'),
    verified: verified === 'true' || verified === 'false' ? verified : undefined,
    minPrice: num(raw.minPrice),
    maxPrice: num(raw.maxPrice),
    gender: gender === 'female' || gender === 'male' ? gender : undefined,
    age: age && AGE_BANDS.includes(age) ? age : undefined,
    language: s('language'),
    sort: (['relevance', 'followers', 'engagement', 'price_low', 'price_high', 'trust'] as const).find((x) => x === sort),
  };
}

async function priceMap(prisma: PrismaService, ids?: string[]): Promise<Map<string, number>> {
  const rates = await prisma.creatorRate.groupBy({ by: ['creatorId'], _min: { minPaise: true }, ...(ids ? { where: { creatorId: { in: ids } } } : {}) });
  return new Map(rates.map((r) => [r.creatorId, Number(r._min.minPaise ?? 0)]));
}

export async function creatorSearchWhere(prisma: PrismaService, f: CreatorSearchFilters, hideTest: boolean): Promise<Prisma.CreatorWhereInput> {
  const and: Prisma.CreatorWhereInput[] = [creatorVisibleWhere(hideTest)];
  const q = f.q?.trim();
  if (q) and.push({ OR: [{ name: { contains: q, mode: 'insensitive' } }, { handle: { contains: q.replace(/^@+/, ''), mode: 'insensitive' } }, { bio: { contains: q, mode: 'insensitive' } }] });
  if (f.category) and.push({ categoryKey: f.category });
  if (f.city) and.push({ city: { equals: f.city, mode: 'insensitive' } });
  if (f.minFollowers !== undefined) and.push({ followers: { gte: f.minFollowers } });
  if (f.maxFollowers !== undefined) and.push({ followers: { lte: f.maxFollowers } });
  if (f.minEngagement !== undefined) and.push({ engagementRate: { gte: f.minEngagement } });
  const tiers = (f.tier ?? '').split(',').map((t) => t.trim()).filter((t) => TIERS.includes(t));
  if (tiers.length) and.push({ tier: { in: tiers as never[] } });
  if (f.verified === 'true') and.push({ OR: [{ flags: { has: 'verified' } }, { trustBand: 'excellent' }] });
  if (f.language) and.push({ languages: { some: { languageCode: f.language } } });
  if (f.gender || f.age) {
    const aud = await prisma.creatorAudience.findMany({
      where: {
        ...(f.gender === 'female' ? { femalePct: { gte: 55 } } : f.gender === 'male' ? { malePct: { gte: 55 } } : {}),
        ...(f.age ? { topAgeBand: f.age } : {}),
      },
      select: { creatorId: true },
    });
    and.push({ id: { in: aud.map((a) => a.creatorId) } });
  }
  if (f.minPrice !== undefined || f.maxPrice !== undefined) {
    const min = f.minPrice ?? 0;
    const max = f.maxPrice ?? Number.MAX_SAFE_INTEGER;
    const prices = await priceMap(prisma);
    const ids = [...prices.entries()].filter(([, p]) => p >= min && p <= max).map(([id]) => id);
    and.push({ OR: [{ id: { in: ids } }, { AND: [{ id: { notIn: [...prices.keys()] } }, { ratePaise: { gte: BigInt(min), lte: BigInt(Math.min(max, Number.MAX_SAFE_INTEGER)) } }] }] });
  }
  return { AND: and };
}

export async function searchCreators(prisma: PrismaService, f: CreatorSearchFilters, hideTest: boolean, limit: number): Promise<CreatorSearchRow[]> {
  const where = await creatorSearchWhere(prisma, f, hideTest);
  const sort = f.sort ?? 'relevance';
  const orderBy: Prisma.CreatorOrderByWithRelationInput[] =
    sort === 'engagement'
      ? [{ engagementRate: 'desc' }, { name: 'asc' }]
      : sort === 'trust'
        ? [{ trustScore: { sort: 'desc', nulls: 'last' } }, { followers: 'desc' }]
        : [{ followers: 'desc' }, { name: 'asc' }];
  const priceSort = sort === 'price_low' || sort === 'price_high';
  const rows = await prisma.creator.findMany({
    where,
    orderBy,
    take: priceSort ? Math.min(500, limit * 10) : limit,
    select: { id: true, handle: true, name: true, avatarUrl: true, categoryKey: true, tier: true, city: true, followers: true, engagementRate: true, flags: true, trustBand: true, trustScore: true, ratePaise: true, languages: { select: { languageCode: true } } },
  });
  const prices = await priceMap(prisma, rows.map((r) => r.id));
  let out = rows.map<CreatorSearchRow>((c) => ({
    id: c.id,
    handle: c.handle.replace(/^@+/, '').toLowerCase(),
    name: c.name,
    avatarUrl: c.avatarUrl ?? null,
    category: c.categoryKey,
    tier: c.tier,
    city: c.city ?? null,
    followers: Math.max(0, c.followers),
    engagementRate: Math.round(c.engagementRate * 100) / 100,
    verified: c.flags.includes('verified') || c.trustBand === 'excellent',
    priceFromPaise: prices.get(c.id) ?? (c.ratePaise != null ? Number(c.ratePaise) : null),
    trustScore: c.trustScore ?? null,
    languages: c.languages.map((l) => l.languageCode),
  }));
  if (priceSort) {
    const dir = sort === 'price_low' ? 1 : -1;
    out = out.sort((a, b) => {
      if (a.priceFromPaise == null) return 1;
      if (b.priceFromPaise == null) return -1;
      return (a.priceFromPaise - b.priceFromPaise) * dir;
    }).slice(0, limit);
  }
  return out;
}
