import { uid, type DemoBrand, type DemoCtx } from './demo.lib.js';

interface SharedPageSpec {
  key: string;
  slug: string;
  name: string;
  bio: string;
  website: string;
  socials: Record<string, string>;
  verified: boolean;
  accounts: { brandIndex: number; role: 'owner' | 'editor' }[];
  campaignsFrom?: { brandIndex: number; take: number };
}

const SHARED_PAGES: SharedPageSpec[] = [
  {
    key: 'velvet-collective',
    slug: 'velvet-collective',
    name: 'Velvet Collective',
    bio: 'A joint label run by partner brands for collab drops and festive edits.',
    website: 'https://collective.velvet-demo.test',
    socials: { instagram: '@velvetcollective' },
    verified: true,
    accounts: [
      { brandIndex: 0, role: 'owner' },
      { brandIndex: 1, role: 'owner' },
      { brandIndex: 2, role: 'editor' },
    ],
    campaignsFrom: { brandIndex: 1, take: 1 },
  },
  {
    key: 'glow-studio',
    slug: 'glow-studio',
    name: 'Glow Studio',
    bio: 'Skincare rituals and studio-tested launches.',
    website: 'https://glow.velvet-demo.test',
    socials: { instagram: '@glowstudio', youtube: '@glowstudio' },
    verified: false,
    accounts: [{ brandIndex: 0, role: 'owner' }],
    campaignsFrom: { brandIndex: 0, take: 2 },
  },
  {
    key: 'fit-and-ride',
    slug: 'fit-and-ride',
    name: 'Fit & Ride',
    bio: 'Move more. Commute cleaner.',
    website: 'https://fitride.velvet-demo.test',
    socials: { instagram: '@fitandride' },
    verified: false,
    accounts: [
      { brandIndex: 2, role: 'owner' },
      { brandIndex: 4, role: 'editor' },
    ],
  },
];

function slugify(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  return base.length >= 3 ? base : `${base || 'brand'}-page`;
}

async function ensurePrimaryPage(ctx: DemoCtx, brand: DemoBrand): Promise<string> {
  const { db } = ctx;
  const existing = await db.brandPageAccount.findFirst({
    where: { brandId: brand.id, role: 'owner', page: { deletedAt: null } },
    orderBy: { addedAt: 'asc' },
    select: { pageId: true },
  });
  if (existing) return existing.pageId;
  const row = await db.brand.findUniqueOrThrow({
    where: { id: brand.id },
    select: { name: true, categoryKey: true, about: true, website: true, logoUrl: true, logoKey: true, coverUrl: true, coverKey: true, verified: true },
  });
  const id = uid('brand_page', brand.key);
  let slug = slugify(row.name);
  if (await db.brandPage.findFirst({ where: { slug, id: { not: id } }, select: { id: true } })) slug = `${slug}-${brand.key}`.slice(0, 60);
  await db.brandPage.upsert({
    where: { id },
    create: {
      id,
      slug,
      name: row.name,
      nameKey: row.name.toLowerCase().replace(/\s+/g, ''),
      categoryKey: row.categoryKey,
      bio: row.about,
      website: row.website,
      logoUrl: row.logoUrl,
      logoKey: row.logoKey,
      coverUrl: row.coverUrl,
      coverKey: row.coverKey,
      verified: row.verified,
    },
    update: {},
  });
  await db.brandPageAccount.upsert({
    where: { pageId_brandId: { pageId: id, brandId: brand.id } },
    create: { pageId: id, brandId: brand.id, role: 'owner' },
    update: {},
  });
  ctx.log('brand_pages', 1);
  return id;
}

export async function seedPages(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  for (const brand of ctx.brands) {
    const pageId = await ensurePrimaryPage(ctx, brand);
    const linked = await db.campaign.updateMany({ where: { brandId: brand.id, pageId: null }, data: { pageId } });
    ctx.log('campaign_pages', linked.count);
  }
  for (const spec of SHARED_PAGES) {
    const accounts = spec.accounts.filter((a) => ctx.brands[a.brandIndex]);
    const lead = ctx.brands[accounts[0]?.brandIndex ?? -1];
    if (!lead) continue;
    const id = uid('brand_page', spec.key);
    const taken = await db.brandPage.findFirst({ where: { slug: spec.slug, id: { not: id } }, select: { id: true } });
    const lookup = await db.brand.findUniqueOrThrow({ where: { id: lead.id }, select: { categoryKey: true, logoUrl: true, coverUrl: true } });
    await db.brandPage.upsert({
      where: { id },
      create: {
        id,
        slug: taken ? `${spec.slug}-demo` : spec.slug,
        name: spec.name,
        nameKey: spec.name.toLowerCase().replace(/\s+/g, ''),
        categoryKey: lookup.categoryKey,
        bio: spec.bio,
        website: spec.website,
        socials: spec.socials,
        logoUrl: lookup.logoUrl,
        coverUrl: lookup.coverUrl,
        verified: spec.verified,
      },
      update: { name: spec.name, bio: spec.bio, website: spec.website, socials: spec.socials, verified: spec.verified },
    });
    for (const a of accounts) {
      const brand = ctx.brands[a.brandIndex]!;
      await db.brandPageAccount.upsert({
        where: { pageId_brandId: { pageId: id, brandId: brand.id } },
        create: { pageId: id, brandId: brand.id, role: a.role },
        update: { role: a.role },
      });
    }
    ctx.log('brand_pages', 1);
    if (spec.campaignsFrom && ctx.brands[spec.campaignsFrom.brandIndex]) {
      const brand = ctx.brands[spec.campaignsFrom.brandIndex]!;
      const primary = await ensurePrimaryPage(ctx, brand);
      const picks = await db.campaign.findMany({
        where: { brandId: brand.id, status: 'live', OR: [{ pageId: primary }, { pageId: id }] },
        orderBy: { id: 'asc' },
        take: spec.campaignsFrom.take,
        select: { id: true },
      });
      if (picks.length) await db.campaign.updateMany({ where: { id: { in: picks.map((p) => p.id) } }, data: { pageId: id } });
    }
  }
  const pages = await db.brandPage.findMany({ where: { deletedAt: null }, orderBy: { slug: 'asc' }, select: { id: true } });
  const followers = ctx.creators.slice(0, 12);
  const follows = followers.flatMap((c, i) => pages.filter((_, j) => (i + j) % 3 === 0).map((p) => ({ pageId: p.id, userId: c.userId })));
  if (follows.length) await db.pageFollow.createMany({ data: follows, skipDuplicates: true });
  for (const p of pages) {
    const count = await db.pageFollow.count({ where: { pageId: p.id } });
    await db.brandPage.update({ where: { id: p.id }, data: { followersCount: count } });
  }
  ctx.log('page_follows', follows.length);
}
