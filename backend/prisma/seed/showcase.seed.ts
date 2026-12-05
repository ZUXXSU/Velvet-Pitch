import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { FEED_SCORE_PAGE_SQL, FEED_SCORE_SQL } from '../../src/modules/marketplace/pages/feed-score.js';
import { uid } from './demo.lib.js';
import { BRAND_PROFILES, EXTRA_BRANDS, TEMPLATES, type BrandProfile, type CampaignTemplate } from './showcase.data.js';

const DAY = 86_400_000;

export interface ShowcaseOptions {
  anchor: Date;
  publicUrl: string;
  log?: (section: string, rows: number) => void;
}

function prng(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function nameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '');
}

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function ensureBrand(db: PrismaClient, profile: BrandProfile, cover: string): Promise<string> {
  const existing = await db.brand.findFirst({ where: { name: profile.name, isTest: false, deletedAt: null }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  const data = {
    logoUrl: null,
    coverUrl: cover,
    website: profile.website,
    about: profile.bio,
    city: profile.city,
    tier: profile.tier,
    verified: profile.tier !== null ? true : undefined,
    handles: Object.values(profile.socials),
  };
  if (existing) {
    await db.brand.update({ where: { id: existing.id }, data });
    return existing.id;
  }
  const id = uid('showcase_brand', profile.name);
  await db.brand.upsert({
    where: { id },
    create: { id, name: profile.name, categoryKey: profile.category, status: 'active', ...data, verified: profile.tier !== null },
    update: data,
  });
  return id;
}

async function ensureMaster(db: PrismaClient, brandId: string, profile: BrandProfile, cover: string): Promise<string> {
  const owned = await db.brandPageAccount.findFirst({
    where: { brandId, role: 'owner', page: { deletedAt: null, isTest: false, kind: { in: ['independent', 'master'] }, nameKey: nameKey(profile.name) } },
    orderBy: { addedAt: 'asc' },
    select: { pageId: true },
  });
  const data = {
    name: profile.name,
    nameKey: nameKey(profile.name),
    kind: 'master' as const,
    parentPageId: null,
    categoryKey: profile.category,
    bio: profile.bio,
    website: profile.website,
    socials: profile.socials,
    verified: true,
    logoUrl: null,
    coverUrl: cover,
    status: 'active' as const,
  };
  let pageId = owned?.pageId;
  if (pageId) await db.brandPage.update({ where: { id: pageId }, data });
  else {
    pageId = uid('showcase_master', profile.name);
    const slug = slugify(profile.name);
    const taken = await db.brandPage.findFirst({ where: { slug, id: { not: pageId } }, select: { id: true } });
    await db.brandPage.upsert({ where: { id: pageId }, create: { id: pageId, slug: taken ? `${slug}-official` : slug, ...data }, update: data });
  }
  await db.brandPageAccount.upsert({ where: { pageId_brandId: { pageId, brandId } }, create: { pageId, brandId, role: 'owner' }, update: { role: 'owner' } });
  return pageId;
}

async function ensureBranches(db: PrismaClient, brandId: string, masterId: string, profile: BrandProfile, cover: string): Promise<string[]> {
  const ids: string[] = [];
  for (const b of profile.branches) {
    const id = uid('showcase_branch', b.name);
    const slug = slugify(b.name);
    const taken = await db.brandPage.findFirst({ where: { slug, id: { not: id } }, select: { id: true } });
    const data = { name: b.name, nameKey: nameKey(b.name), kind: 'branch' as const, parentPageId: masterId, categoryKey: profile.category, bio: b.bio, website: profile.website, coverUrl: cover, logoUrl: null, status: 'active' as const };
    await db.brandPage.upsert({ where: { id }, create: { id, slug: taken ? `${slug}-page` : slug, socials: {}, ...data }, update: data });
    await db.brandPageAccount.upsert({ where: { pageId_brandId: { pageId: id, brandId } }, create: { pageId: id, brandId, role: 'owner' }, update: {} });
    await db.branchRequest.upsert({
      where: { id: uid('showcase_branch_request', b.name) },
      create: { id: uid('showcase_branch_request', b.name), pageId: id, masterPageId: masterId, brandId, message: `${b.name} is operated by ${profile.name}.`, status: 'approved', decidedByType: 'master_owner' },
      update: {},
    });
    ids.push(id);
  }
  return ids;
}

async function ensureCampaign(
  db: PrismaClient,
  opts: ShowcaseOptions,
  brandId: string,
  pageId: string,
  profile: BrandProfile,
  tpl: CampaignTemplate,
  index: number,
  cover: string,
): Promise<{ id: string; completed: boolean; slots: number; budgetPaise: number }> {
  const id = uid('showcase_campaign', `${profile.name}:${tpl.title}`);
  const rand = prng(id);
  const completed = index < 2;
  const publishedAt = new Date(opts.anchor.getTime() - (completed ? 40 + index * 10 : 1 + Math.floor(rand() * 18)) * DAY);
  const deadline = startOfDay(new Date(completed ? publishedAt.getTime() + 21 * DAY : opts.anchor.getTime() + (10 + Math.floor(rand() * 35)) * DAY));
  const budgetPaise = (tpl.budgetRupees ?? 0) * 100;
  const base = {
    pageId,
    coverUrl: cover,
    status: completed ? ('completed' as const) : ('live' as const),
    publishedAt,
    deadline,
    closedAt: completed ? deadline : null,
    isTest: false,
  };
  const exists = await db.campaign.findUnique({ where: { id }, select: { id: true } });
  if (exists) await db.campaign.update({ where: { id }, data: base });
  else {
    await db.campaign.create({
      data: {
        id,
        brandId,
        title: tpl.title,
        type: tpl.type,
        contentType: tpl.contentType,
        budgetPaise: tpl.budgetRupees ? BigInt(budgetPaise) : null,
        productValuePaise: tpl.productRupees ? BigInt(tpl.productRupees * 100) : null,
        slots: tpl.slots,
        guidelines: tpl.brief,
        creditCost: tpl.type === 'paid' ? Math.min(60, 15 + Math.round((tpl.budgetRupees ?? 0) / 5000)) : 10,
        createdAt: new Date(publishedAt.getTime() - 2 * DAY),
        ...base,
      },
    });
    await db.campaignDeliverable.createMany({
      data: tpl.deliverables.map((label, i) => ({ id: uid('showcase_deliverable', `${id}:${i}`), campaignId: id, label, contentType: tpl.contentType, position: i })),
      skipDuplicates: true,
    });
  }
  await db.campaignCriteria.upsert({
    where: { campaignId: id },
    create: { campaignId: id, categoryKey: profile.category, minFollowers: tpl.minFollowers ?? null, anyLocation: true },
    update: { categoryKey: profile.category },
  });
  return { id, completed, slots: tpl.slots, budgetPaise };
}

export async function seedShowcase(db: PrismaClient, opts: ShowcaseOptions): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const bump = (k: string, n = 1) => {
    counts[k] = (counts[k] ?? 0) + n;
    opts.log?.(`showcase_${k}`, n);
  };
  const coverFor = (category: string) => `${opts.publicUrl.replace(/\/$/, '')}/images/covers/${category}.png`;
  const categories = new Set((await db.category.findMany({ select: { key: true } })).map((c) => c.key));
  const creators = await db.creator.findMany({
    where: { isTest: false, status: 'active', terminatedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, userId: true, kycStatus: true },
  });
  const profiles: BrandProfile[] = [...Object.entries(BRAND_PROFILES).map(([name, p]) => ({ name, ...p })), ...EXTRA_BRANDS].filter((p) => categories.has(p.category));
  const zephyrOwner = await db.brandMember.findFirst({ where: { role: 'owner', removedAt: null, brand: { name: 'Zephyr Tech', isTest: false } }, select: { userId: true } });
  const allPageIds: string[] = [];
  for (const profile of profiles) {
    const cover = coverFor(profile.category);
    const brandId = await ensureBrand(db, profile, cover);
    bump('brands');
    if (EXTRA_BRANDS.some((e) => e.name === profile.name) && zephyrOwner) {
      await db.brandMember.upsert({ where: { brandId_userId: { brandId, userId: zephyrOwner.userId } }, create: { brandId, userId: zephyrOwner.userId, role: 'owner' }, update: {} });
    }
    const masterId = await ensureMaster(db, brandId, profile, cover);
    const branchIds = await ensureBranches(db, brandId, masterId, profile, cover);
    const pageIds = [masterId, ...branchIds];
    allPageIds.push(...pageIds);
    bump('pages', pageIds.length);
    const templates = TEMPLATES[profile.name] ?? TEMPLATES[profile.category] ?? [];
    for (const [i, tpl] of templates.entries()) {
      const pageId = pageIds[i % pageIds.length]!;
      const c = await ensureCampaign(db, opts, brandId, pageId, profile, tpl, i, cover);
      bump('campaigns');
      const rand = prng(`apps:${c.id}`);
      const n = c.completed ? Math.min(3, c.slots) : 2 + Math.floor(rand() * 4);
      const start = Math.floor(rand() * Math.max(1, creators.length - n));
      const picked = creators.slice(start, start + n);
      for (const [j, cr] of picked.entries()) {
        const appId = uid('showcase_application', `${c.id}:${cr.id}`);
        const status = c.completed ? 'completed' : j === 0 ? 'shortlisted' : 'applied';
        const appliedAt = new Date(opts.anchor.getTime() - (c.completed ? 45 : 1 + j) * DAY);
        await db.application.upsert({
          where: { campaignId_creatorId: { campaignId: c.id, creatorId: cr.id } },
          create: {
            id: appId,
            campaignId: c.id,
            creatorId: cr.id,
            status,
            creditCost: 20,
            note: 'Excited to collaborate. My audience is a strong fit for this brief.',
            appliedAt,
            decidedAt: status === 'applied' ? null : new Date(appliedAt.getTime() + 2 * DAY),
            completedAt: c.completed ? new Date(appliedAt.getTime() + 25 * DAY) : null,
          },
          update: {},
        });
        bump('applications');
        if (c.completed) {
          const app = await db.application.findUniqueOrThrow({ where: { campaignId_creatorId: { campaignId: c.id, creatorId: cr.id } }, select: { id: true, completedAt: true } });
          const r = prng(`review:${app.id}`);
          const s = () => 4 + (r() > 0.35 ? 1 : 0);
          const cScores = { paymentTimeliness: s(), communication: s(), briefClarity: s() };
          const bScores = { quality: s(), timeliness: s(), professionalism: s() };
          const avg = (o: Record<string, number>) => Math.round((Object.values(o).reduce((a, b) => a + b, 0) / 3) * 100) / 100;
          const weight = c.budgetPaise ? Math.max(1, c.budgetPaise / Math.max(1, c.slots) / 100_000) : 1;
          const at = new Date((app.completedAt ?? opts.anchor).getTime() + DAY);
          const owner = await db.brandMember.findFirst({ where: { brandId, role: 'owner', removedAt: null }, select: { userId: true } });
          await db.review.upsert({
            where: { applicationId_direction: { applicationId: app.id, direction: 'creator_to_brand' } },
            create: { id: uid('showcase_review', `${app.id}:c2b`), applicationId: app.id, direction: 'creator_to_brand', reviewerUserId: cr.userId, brandId, creatorId: cr.id, scores: cScores, overall: avg(cScores), weight, text: 'Clear brief, quick feedback and payment on time.', revealedAt: new Date(at.getTime() + DAY), createdAt: at },
            update: {},
          });
          if (owner) {
            await db.review.upsert({
              where: { applicationId_direction: { applicationId: app.id, direction: 'brand_to_creator' } },
              create: { id: uid('showcase_review', `${app.id}:b2c`), applicationId: app.id, direction: 'brand_to_creator', reviewerUserId: owner.userId, brandId, creatorId: cr.id, scores: bScores, overall: avg(bScores), weight, text: 'Great storytelling and delivered before the deadline.', revealedAt: new Date(at.getTime() + DAY), createdAt: at },
              update: {},
            });
          }
          bump('reviews', owner ? 2 : 1);
        }
      }
      const total = await db.application.count({ where: { campaignId: c.id } });
      const filled = await db.application.count({ where: { campaignId: c.id, status: { in: ['completed', 'live', 'content_submitted'] } } });
      await db.campaign.update({ where: { id: c.id }, data: { applicantsCount: total, slotsFilled: Math.min(filled, c.slots) } });
    }
  }
  for (const [pi, pageId] of allPageIds.entries()) {
    const r = prng(`follows:${pageId}`);
    const share = 0.25 + r() * 0.5;
    const follows = creators
      .filter(() => r() < share)
      .map((c, k) => ({ pageId, userId: c.userId, createdAt: new Date(opts.anchor.getTime() - Math.floor(((k * 7 + pi) % 90) + r() * 3) * DAY) }));
    if (follows.length) await db.pageFollow.createMany({ data: follows, skipDuplicates: true });
    const followersCount = await db.pageFollow.count({ where: { pageId } });
    await db.brandPage.update({ where: { id: pageId }, data: { followersCount } });
    bump('follows', follows.length);
    const base = 40 + Math.floor(r() * 160);
    const views = Array.from({ length: 90 }, (_, d) => {
      const date = startOfDay(new Date(opts.anchor.getTime() - (89 - d) * DAY));
      const trend = 1 + d / 60;
      const weekend = [0, 6].includes(date.getUTCDay()) ? 1.35 : 1;
      return { pageId, date, views: Math.round(base * trend * weekend * (0.75 + r() * 0.5)) };
    });
    await db.brandPageViewDaily.createMany({ data: views, skipDuplicates: true });
    bump('page_view_days', views.length);
  }
  const live = await db.campaign.findMany({ where: { status: 'live', isTest: false }, select: { id: true }, orderBy: { id: 'asc' } });
  const saves = creators.slice(0, 20).flatMap((c, i) => live.filter((_, j) => (i + j) % 6 === 0).map((l) => ({ userId: c.userId, campaignId: l.id })));
  if (saves.length) await db.savedCampaign.createMany({ data: saves, skipDuplicates: true });
  bump('saves', saves.length);
  const verifiedCreators = creators.filter((c) => c.kycStatus === 'verified');
  for (const [i, c] of verifiedCreators.entries()) {
    const done = await db.application.count({ where: { creatorId: c.id, status: 'completed' } });
    const tier = done >= 3 && i % 3 === 0 ? 'pro' : done >= 1 ? 'rising' : null;
    if (tier) await db.creator.update({ where: { id: c.id }, data: { badgeTier: tier } });
  }
  await seedModeration(db, opts, creators);
  bump('moderation');
  await db.brand.updateMany({ where: { logoUrl: { contains: 'ui-avatars.com' } }, data: { logoUrl: null } });
  await db.brandPage.updateMany({ where: { logoUrl: { contains: 'ui-avatars.com' } }, data: { logoUrl: null } });
  await db.creator.updateMany({ where: { avatarUrl: { contains: 'ui-avatars.com' } }, data: { avatarUrl: null } });
  await db.user.updateMany({ where: { avatarUrl: { contains: 'ui-avatars.com' } }, data: { avatarUrl: null } });
  await db.$executeRawUnsafe(FEED_SCORE_SQL);
  await db.$executeRawUnsafe(FEED_SCORE_PAGE_SQL);
  return counts;
}

async function seedModeration(db: PrismaClient, opts: ShowcaseOptions, creators: { id: string; userId: string }[]): Promise<void> {
  const admin = await db.user.findFirst({ where: { kind: 'admin', status: 'active' }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  const wander = await db.brand.findFirst({ where: { name: 'Wanderloom', isTest: false }, select: { id: true } });
  const live = await db.campaign.findFirst({ where: { status: 'live', isTest: false, brand: { name: 'Umami Bowls' } }, orderBy: { id: 'asc' }, select: { id: true } });
  const now = opts.anchor.getTime();
  const reports = [
    { key: 'sc-r1', reporter: creators[1], targetType: 'brand', targetId: wander?.id, reason: 'non_payment', details: 'Payment pending 40 days after the vlog went live.', ageH: 30, status: 'open' },
    { key: 'sc-r2', reporter: creators[2], targetType: 'brand', targetId: wander?.id, reason: 'non_payment', details: 'Same issue, invoices not acknowledged.', ageH: 6, status: 'open' },
    { key: 'sc-r3', reporter: creators[3], targetType: 'campaign', targetId: live?.id, reason: 'spam', details: 'Looks like a duplicate listing.', ageH: 100, status: 'resolved' },
    { key: 'sc-r4', reporter: creators[4], targetType: 'creator', targetId: creators[9]?.id, reason: 'fake_followers', details: 'Sudden follower spike from inactive accounts.', ageH: 80, status: 'open' },
  ];
  for (const r of reports) {
    if (!r.reporter || !r.targetId) continue;
    const createdAt = new Date(now - r.ageH * 3_600_000);
    const urgent = r.reason === 'non_payment';
    await db.report.upsert({
      where: { id: uid('showcase_report', r.key) },
      create: {
        id: uid('showcase_report', r.key),
        reporterId: r.reporter.userId,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        priority: urgent ? 'high' : 'normal',
        status: r.status,
        outcome: r.status === 'resolved' ? 'dismiss' : null,
        resolvedById: r.status === 'resolved' ? (admin?.id ?? null) : null,
        resolvedAt: r.status === 'resolved' ? new Date(createdAt.getTime() + 20 * 3_600_000) : null,
        assigneeId: r.key === 'sc-r1' ? (admin?.id ?? null) : null,
        dueAt: new Date(createdAt.getTime() + (urgent ? 24 : 72) * 3_600_000),
        createdAt,
      },
      update: {},
    });
  }
  const snapshot = (tier: string, completed: number, avg: number, count: number) => ({
    tier,
    eligible: true,
    criteria: [
      { key: 'completedCampaigns', label: 'Completed campaigns', required: 5, actual: completed, met: true },
      { key: 'minAvgRating', label: 'Average rating', required: 4.2, actual: avg, met: true },
      { key: 'minRatings', label: 'Number of ratings', required: 10, actual: count, met: true },
    ],
  });
  const nomad = await db.brand.findFirst({ where: { name: 'Nomad Threads', isTest: false }, select: { id: true } });
  if (nomad) {
    await db.verificationCandidate.upsert({ where: { id: uid('showcase_candidate', 'nomad-top') }, create: { id: uid('showcase_candidate', 'nomad-top'), subjectType: 'brand', subjectId: nomad.id, tier: 'top_brand', snapshot: snapshot('top_brand', 22, 4.6, 34) }, update: {} });
  }
  const rising = await db.creator.findFirst({ where: { badgeTier: 'rising', isTest: false }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  if (rising) {
    await db.verificationCandidate.upsert({ where: { id: uid('showcase_candidate', 'creator-pro') }, create: { id: uid('showcase_candidate', 'creator-pro'), subjectType: 'creator', subjectId: rising.id, tier: 'pro', snapshot: snapshot('pro', 6, 4.5, 12) }, update: {} });
  }
  const suspect = creators[9];
  if (admin && suspect) {
    const c = await db.creator.findUnique({ where: { id: suspect.id }, select: { name: true } });
    await db.enforcementAction.upsert({
      where: { id: uid('showcase_enforcement', 'creator-pending') },
      create: { id: uid('showcase_enforcement', 'creator-pending'), targetType: 'creator', targetId: suspect.id, targetName: c?.name ?? 'Creator', action: 'suspend', reason: 'Fake follower report under investigation.', status: 'pending_approval', requiresSecondApproval: true, createdById: admin.id },
      update: {},
    });
  }
}
