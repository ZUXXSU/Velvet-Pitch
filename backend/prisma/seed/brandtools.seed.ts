import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import { uid } from './demo.lib.js';

const NS = 'brandtools';
const AGENCY_EMAIL = 'agency@velvetpitch.dev';
const AGENCY_BRANDS = ['ananya@kaya.com', 'preeti.varma@zephyrtech.test', 'alisha.gill@pulsefit.test'];
const PERMS: string[][] = [
  ['brand.read', 'campaign.read', 'campaign.create', 'campaign.update', 'campaign.publish', 'application.read', 'application.decide', 'creator.read', 'report.read'],
  ['brand.read', 'campaign.read', 'campaign.create', 'campaign.update', 'application.read', 'creator.read', 'report.read'],
  ['brand.read', 'campaign.read', 'application.read', 'creator.read', 'report.read'],
];

const STARTERS: Record<string, { name: string; description: string; title: string; type: 'paid' | 'barter'; contentType: 'reel' | 'post' | 'video' | 'story' | 'mixed'; budget: number | null; slots: number; deliverables: string[]; guidelines: string; tiers: string[] }[]> = {
  beauty: [
    { name: 'Product launch reels', description: 'Get-ready-with-me reels for a new launch.', title: 'Launch GRWM reels', type: 'paid', contentType: 'reel', budget: 1500000, slots: 10, deliverables: ['1 Instagram reel (30–60s)', '2 stories with link sticker'], guidelines: 'Show the product in natural light, mention the key ingredient and tag the brand.', tiers: ['micro', 'macro'] },
    { name: 'Barter skincare trial', description: 'Seed product with micro creators for honest reviews.', title: '14-day skincare trial', type: 'barter', contentType: 'mixed', budget: null, slots: 20, deliverables: ['Day 1 and Day 14 story', '1 review post'], guidelines: 'Share your honest routine before and after. No filters on skin.', tiers: ['nano', 'micro'] },
  ],
  fashion: [{ name: 'Festive lookbook', description: 'Styling carousel for a seasonal drop.', title: 'Festive lookbook', type: 'paid', contentType: 'post', budget: 2000000, slots: 8, deliverables: ['1 carousel (5+ looks)', '1 reel transition'], guidelines: 'Style three outfits from the drop with your own accessories.', tiers: ['micro', 'macro'] }],
  tech: [{ name: 'Unboxing and review', description: 'Long-form review for a gadget.', title: 'Unboxing and first impressions', type: 'paid', contentType: 'video', budget: 3000000, slots: 5, deliverables: ['1 YouTube video (8+ min)', '1 short'], guidelines: 'Cover setup, top 3 features and one honest con.', tiers: ['macro', 'mega'] }],
  food: [{ name: 'Recipe reel', description: 'Quick recipe featuring the product.', title: '60-second recipe reel', type: 'paid', contentType: 'reel', budget: 800000, slots: 12, deliverables: ['1 recipe reel', '1 story poll'], guidelines: 'Ingredient shot first; product visible in the final plate.', tiers: ['nano', 'micro'] }],
  fitness: [{ name: '30-day challenge', description: 'Challenge series with weekly check-ins.', title: '30-day fitness challenge', type: 'paid', contentType: 'mixed', budget: 2500000, slots: 6, deliverables: ['4 weekly reels', 'Daily stories in week 1'], guidelines: 'Track progress honestly and use the challenge hashtag.', tiers: ['micro', 'macro'] }],
  travel: [{ name: 'Stay review', description: 'Hotel or homestay experience.', title: 'Weekend stay review', type: 'barter', contentType: 'mixed', budget: null, slots: 4, deliverables: ['1 reel', '1 carousel', '3 stories'], guidelines: 'Feature the room, food and one local experience.', tiers: ['micro', 'macro'] }],
  parenting: [{ name: 'Parent-tested', description: 'Real-family product trials.', title: 'Parent-tested picks', type: 'barter', contentType: 'post', budget: null, slots: 15, deliverables: ['1 post', '2 stories'], guidelines: 'Show everyday use; keep children’s faces optional.', tiers: ['nano', 'micro'] }],
  automotive: [{ name: 'Test ride', description: 'First ride impressions.', title: 'Test ride impressions', type: 'paid', contentType: 'video', budget: 2000000, slots: 5, deliverables: ['1 video', '1 reel'], guidelines: 'Ride in daylight, wear safety gear, mention range and charging.', tiers: ['micro', 'macro'] }],
  lifestyle: [{ name: 'Day in my life', description: 'Organic placement in daily content.', title: 'Day in my life feature', type: 'paid', contentType: 'reel', budget: 1000000, slots: 10, deliverables: ['1 reel'], guidelines: 'Place the product naturally within your routine.', tiers: ['nano', 'micro', 'macro'] }],
};

export async function seedBrandTools(db: PrismaClient): Promise<Record<string, number>> {
  const counts: Record<string, number> = { starters: 0, templates: 0, agencyMembers: 0, grants: 0 };
  for (const [cat, list] of Object.entries(STARTERS)) {
    const exists = await db.category.findUnique({ where: { key: cat }, select: { key: true } });
    if (!exists) continue;
    for (const [i, s] of list.entries()) {
      const starterKey = `${cat}-${i}`;
      const brief = { title: s.title, type: s.type, contentType: s.contentType, guidelines: s.guidelines, budgetPaise: s.budget, productValuePaise: null, slots: s.slots, deliverables: s.deliverables.map((label) => ({ label, contentType: null, quantity: 1 })), criteria: { categoryKey: cat, minFollowers: null, minEngagement: null, anyLocation: true, tiers: s.tiers, languages: [], locations: [] } };
      await db.campaignTemplate.upsert({
        where: { starterKey },
        create: { id: uid(NS, `starter-${starterKey}`), starterKey, brandId: null, categoryKey: cat, name: s.name, description: s.description, brief: brief as unknown as Prisma.InputJsonValue },
        update: { name: s.name, description: s.description, brief: brief as unknown as Prisma.InputJsonValue },
      });
      counts.starters!++;
    }
  }
  const owners = await db.user.findMany({ where: { email: { in: AGENCY_BRANDS } }, select: { id: true, email: true, passwordHash: true, brandMembers: { where: { role: 'owner', removedAt: null }, select: { brandId: true, brand: { select: { categoryKey: true } } } } } });
  const ordered = AGENCY_BRANDS.map((e) => owners.find((o) => o.email === e)).filter((o): o is NonNullable<typeof o> => !!o && o.brandMembers.length > 0);
  if (!ordered.length) return counts;
  const agency = await db.user.upsert({
    where: { email: AGENCY_EMAIL },
    create: { id: uid(NS, 'agency-user'), kind: 'brand_member', name: 'Riya Kapoor (Glow Agency)', email: AGENCY_EMAIL, emailVerifiedAt: new Date(), passwordHash: ordered[0]!.passwordHash },
    update: { passwordHash: ordered[0]!.passwordHash },
  });
  for (const [i, o] of ordered.entries()) {
    const brandId = o.brandMembers[0]!.brandId;
    await db.brandMember.upsert({
      where: { brandId_userId: { brandId, userId: agency.id } },
      create: { id: uid(NS, `member-${brandId}`), brandId, userId: agency.id, role: i === 2 ? 'analyst' : 'campaign_manager', invitedById: o.id },
      update: { removedAt: null },
    });
    counts.agencyMembers!++;
    await db.brandAgencyGrant.upsert({
      where: { brandId_email: { brandId, email: AGENCY_EMAIL } },
      create: { id: uid(NS, `grant-${brandId}`), brandId, email: AGENCY_EMAIL, userId: agency.id, agencyName: 'Glow Agency', permissions: PERMS[i]!, invitedById: o.id },
      update: { userId: agency.id, revokedAt: null },
    });
    counts.grants!++;
    const source = await db.campaign.findFirst({ where: { brandId, deletedAt: null, status: { in: ['live', 'completed'] } }, orderBy: { createdAt: 'asc' }, select: { id: true, title: true, type: true, contentType: true, guidelines: true, budgetPaise: true, productValuePaise: true, slots: true, deliverables: { select: { label: true, contentType: true, quantity: true } } } });
    if (source) {
      const brief = { title: source.title, type: source.type, contentType: source.contentType, guidelines: source.guidelines, budgetPaise: source.budgetPaise == null ? null : Number(source.budgetPaise), productValuePaise: source.productValuePaise == null ? null : Number(source.productValuePaise), slots: source.slots, deliverables: source.deliverables, criteria: { categoryKey: o.brandMembers[0]!.brand.categoryKey, minFollowers: null, minEngagement: null, anyLocation: true, tiers: [], languages: [], locations: [] } };
      const id = uid(NS, `tpl-${brandId}`);
      await db.campaignTemplate.upsert({ where: { id }, create: { id, brandId, categoryKey: o.brandMembers[0]!.brand.categoryKey, name: `${source.title} playbook`, description: 'Saved from a past campaign.', brief: brief as unknown as Prisma.InputJsonValue, createdById: o.id }, update: {} });
      counts.templates!++;
    }
  }
  return counts;
}
