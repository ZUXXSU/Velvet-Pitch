import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AppError } from '../../common/errors.js';
import { requireCreator } from '../marketplace/access.js';
import { DELIVERABLES, type RateCardBody } from './discovery.schemas.js';

const BAND_MULT: Record<string, number> = { nano: 0.45, micro: 1, macro: 3.2, mega: 8, celebrity: 20 };
const BASELINE_REEL_PAISE: Record<string, number> = { nano: 300_000, micro: 800_000, macro: 2_500_000, mega: 7_500_000, celebrity: 25_000_000 };
const DELIVERABLE_MULT: Record<string, number> = { reel: 1, post: 0.6, story: 0.35, video: 1.6, ugc: 0.8, live: 1.2 };
const CONTENT_MULT: Record<string, number> = { reel: 1, post: 0.6, story: 0.35, video: 1.6, mixed: 1.2 };
const BAND_LABEL: Record<string, string> = { nano: '1K–10K', micro: '10K–50K', macro: '50K–500K', mega: '500K–1M', celebrity: '1M+' };

const round500 = (p: number) => Math.max(50_000, Math.round(p / 50_000) * 50_000);

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

@Injectable()
export class RateCardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(user: AuthUser) {
    const creatorId = requireCreator(user);
    const rows = await this.prisma.creatorRate.findMany({ where: { creatorId } });
    const order = (d: string) => DELIVERABLES.indexOf(d as (typeof DELIVERABLES)[number]);
    return { data: rows.sort((a, b) => order(a.deliverable) - order(b.deliverable)).map((r) => ({ deliverable: r.deliverable, minPaise: Number(r.minPaise), maxPaise: r.maxPaise != null ? Number(r.maxPaise) : null, updatedAt: r.updatedAt.toISOString() })) };
  }

  async put(user: AuthUser, body: RateCardBody) {
    const creatorId = requireCreator(user);
    const seen = new Set<string>();
    for (const i of body.items) {
      if (seen.has(i.deliverable)) throw AppError.badRequest('DUPLICATE_DELIVERABLE', 'Each deliverable can appear once');
      seen.add(i.deliverable);
    }
    await this.prisma.$transaction([
      this.prisma.creatorRate.deleteMany({ where: { creatorId, deliverable: { notIn: [...seen] } } }),
      ...body.items.map((i) =>
        this.prisma.creatorRate.upsert({
          where: { creatorId_deliverable: { creatorId, deliverable: i.deliverable } },
          create: { creatorId, deliverable: i.deliverable, minPaise: BigInt(i.minPaise), maxPaise: i.maxPaise != null ? BigInt(i.maxPaise) : null },
          update: { minPaise: BigInt(i.minPaise), maxPaise: i.maxPaise != null ? BigInt(i.maxPaise) : null },
        }),
      ),
    ]);
    const min = body.items.length ? Math.min(...body.items.map((i) => i.minPaise)) : null;
    await this.prisma.creator.update({ where: { id: creatorId }, data: { ratePaise: min != null ? BigInt(min) : null } });
    return this.get(user);
  }

  async suggestions(user: AuthUser) {
    const creatorId = requireCreator(user);
    const c = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { tier: true, categoryKey: true, engagementRate: true, followers: true } });
    if (!c) throw AppError.notFound('Creator');
    const camps = await this.prisma.campaign.findMany({
      where: { type: 'paid', budgetPaise: { gt: 0 }, slots: { gt: 0 }, deletedAt: null, status: { in: ['live', 'paused', 'completed'] }, OR: [{ criteria: { categoryKey: c.categoryKey } }, { brand: { categoryKey: c.categoryKey } }] },
      select: { budgetPaise: true, slots: true, contentType: true, criteriaTiers: { select: { tier: true } } },
      take: 500,
    });
    const samples = camps.map((k) => {
      const perSlot = Number(k.budgetPaise) / k.slots / (CONTENT_MULT[k.contentType] ?? 1);
      const tiers = k.criteriaTiers.map((t) => t.tier);
      const avgBand = tiers.length ? tiers.reduce((a, t) => a + (BAND_MULT[t] ?? 1), 0) / tiers.length : 1;
      return perSlot / avgBand;
    });
    const useMarket = samples.length >= 3;
    const microReel = useMarket ? median(samples) : BASELINE_REEL_PAISE.micro!;
    const band = BAND_MULT[c.tier] ?? 1;
    const erMult = Math.max(0.7, Math.min(1.4, (c.engagementRate || 3) / 3));
    const reel = useMarket ? microReel * band * erMult : (BASELINE_REEL_PAISE[c.tier] ?? microReel) * erMult;
    const items = DELIVERABLES.map((d) => {
      const mid = reel * (DELIVERABLE_MULT[d] ?? 1);
      return { deliverable: d, lowPaise: round500(mid * 0.75), midPaise: round500(mid), highPaise: round500(mid * 1.3), basis: useMarket ? 'market' : 'baseline' };
    });
    return { band: BAND_LABEL[c.tier] ?? c.tier, tier: c.tier, engagementRate: Math.round(c.engagementRate * 100) / 100, category: c.categoryKey, sample: samples.length, items };
  }
}
