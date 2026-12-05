import { createHash } from 'node:crypto';
import { uid, type Db, type DemoCtx } from './demo.lib.js';

const BASE: Record<string, number> = { nano: 300_000, micro: 800_000, macro: 2_500_000, mega: 7_500_000, celebrity: 25_000_000 };
const MULT: Record<string, number> = { reel: 1, post: 0.6, story: 0.35, video: 1.6, ugc: 0.8 };
const AGES = ['18-24', '18-24', '25-34', '25-34', '35-44', '13-17', '45+'];

function h(s: string): number {
  return parseInt(createHash('sha1').update(s).digest('hex').slice(0, 8), 16);
}

const r500 = (p: number) => Math.max(50_000, Math.round(p / 50_000) * 50_000);

export async function seedDiscoveryData(db: Db, log: (section: string, rows: number) => void = () => undefined): Promise<void> {
  const creators = await db.creator.findMany({ where: { deletedAt: null }, select: { id: true, userId: true, tier: true, engagementRate: true, categoryKey: true, city: true } });
  let rates = 0;
  let audiences = 0;
  for (const c of creators) {
    const x = h(c.id);
    const female = 30 + (x % 55);
    await db.creatorAudience.upsert({
      where: { creatorId: c.id },
      create: { creatorId: c.id, femalePct: female, malePct: 100 - female, topAgeBand: AGES[x % AGES.length]! },
      update: {},
    });
    audiences++;
    const er = Math.max(0.7, Math.min(1.4, (c.engagementRate || 3) / 3));
    const base = (BASE[c.tier] ?? BASE.micro!) * er * (0.85 + (x % 30) / 100);
    const keys = Object.keys(MULT).filter((_, i) => (x >> i) % 3 !== 0 || i === 0);
    for (const d of keys) {
      const min = r500(base * MULT[d]!);
      const existing = await db.creatorRate.findUnique({ where: { creatorId_deliverable: { creatorId: c.id, deliverable: d } }, select: { id: true } });
      if (!existing) {
        await db.creatorRate.create({ data: { creatorId: c.id, deliverable: d, minPaise: BigInt(min), maxPaise: BigInt(r500(min * 1.4)) } });
        rates++;
      }
    }
    const minRate = r500(base * MULT.story!);
    await db.creator.updateMany({ where: { id: c.id, ratePaise: null }, data: { ratePaise: BigInt(minRate) } });
  }
  log('discovery_audiences', audiences);
  log('discovery_rates', rates);

  const completed = await db.application.findMany({
    where: { status: 'completed' },
    select: { id: true, creatorId: true, completedAt: true, creator: { select: { userId: true } }, campaign: { select: { brandId: true, title: true } } },
    take: 400,
  });
  let reviews = 0;
  for (const a of completed) {
    const x = h(`c2b:${a.id}`);
    const at = a.completedAt ?? new Date();
    const scores = { paymentTimeliness: 3 + (x % 3), communication: 3 + ((x >> 3) % 3), briefClarity: 4 + ((x >> 5) % 2) };
    const overall = Math.round(((scores.paymentTimeliness + scores.communication + scores.briefClarity) / 3) * 100) / 100;
    const exists = await db.review.findUnique({ where: { applicationId_direction: { applicationId: a.id, direction: 'creator_to_brand' } }, select: { id: true } });
    if (!exists) {
      await db.review.create({
        data: {
          id: uid('review', `c2b:${a.id}`),
          applicationId: a.id,
          direction: 'creator_to_brand',
          reviewerUserId: a.creator.userId,
          brandId: a.campaign.brandId,
          creatorId: a.creatorId,
          scores,
          overall,
          text: x % 2 ? 'Clear brief and quick replies. Payment landed as promised.' : 'Smooth collab, would work with them again.',
          createdAt: at,
          revealedAt: at,
        },
      });
      reviews++;
    }
    const y = h(`b2c:${a.id}`);
    const brandMember = await db.brandMember.findFirst({ where: { brandId: a.campaign.brandId, removedAt: null }, select: { userId: true } });
    const exists2 = await db.review.findUnique({ where: { applicationId_direction: { applicationId: a.id, direction: 'brand_to_creator' } }, select: { id: true } });
    if (!exists2 && brandMember) {
      const s2 = { quality: 4 + (y % 2), timeliness: 3 + (y % 3), professionalism: 4 + ((y >> 2) % 2) };
      await db.review.create({
        data: {
          id: uid('review', `b2c:${a.id}`),
          applicationId: a.id,
          direction: 'brand_to_creator',
          reviewerUserId: brandMember.userId,
          brandId: a.campaign.brandId,
          creatorId: a.creatorId,
          scores: s2,
          overall: Math.round(((s2.quality + s2.timeliness + s2.professionalism) / 3) * 100) / 100,
          text: 'Great content, delivered on brief.',
          createdAt: at,
          revealedAt: at,
        },
      });
      reviews++;
    }
  }
  log('discovery_reviews', reviews);

  const topCreators = creators.slice(0, 6);
  let saved = 0;
  for (const c of topCreators) {
    const id = uid('saved_search', `creator:${c.id}`);
    await db.savedSearch.upsert({
      where: { id },
      create: { id, userId: c.userId, kind: 'campaigns', name: `${c.categoryKey} paid collabs`, filters: { category: c.categoryKey, type: 'paid' }, alerts: true, newCount: 2, lastCheckedAt: new Date(Date.now() - 7 * 86_400_000) },
      update: {},
    });
    saved++;
  }
  const members = await db.brandMember.findMany({ where: { removedAt: null, role: 'owner' }, select: { userId: true, brand: { select: { categoryKey: true } } }, take: 6 });
  for (const m of members) {
    const id = uid('saved_search', `brand:${m.userId}`);
    await db.savedSearch.upsert({
      where: { id },
      create: { id, userId: m.userId, kind: 'creators', name: `${m.brand.categoryKey} micro creators`, filters: { category: m.brand.categoryKey, tier: 'micro,macro', minEngagement: 3, sort: 'engagement' }, alerts: true, newCount: 1, lastCheckedAt: new Date(Date.now() - 7 * 86_400_000) },
      update: {},
    });
    saved++;
  }
  log('discovery_saved_searches', saved);
}

export async function seedDiscovery(ctx: DemoCtx): Promise<void> {
  await seedDiscoveryData(ctx.db, ctx.log);
}
