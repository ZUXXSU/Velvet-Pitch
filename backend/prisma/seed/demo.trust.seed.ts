import { uid, type DemoCtx } from './demo.lib.js';

const DAY = 86_400_000;

function nameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '');
}

async function adminId(ctx: DemoCtx): Promise<string | null> {
  if (ctx.superAdminUserId) return ctx.superAdminUserId;
  const a = await ctx.db.user.findFirst({ where: { kind: 'admin' }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  return a?.id ?? null;
}

async function seedHierarchy(ctx: DemoCtx, admin: string | null): Promise<void> {
  const { db } = ctx;
  const masters = [
    { key: 'aurora-group', name: 'Aurora Beauty Group', slug: 'aurora-beauty-group', bio: 'Official master page for Aurora Beauty Group and its authorised sellers.' },
    { key: 'trailblaze-mobility', name: 'Trailblaze Mobility', slug: 'trailblaze-mobility', bio: 'Official master page for Trailblaze Mobility dealers and partners.' },
  ];
  const category = (await db.category.findFirst({ orderBy: { position: 'asc' }, select: { key: true } }))?.key ?? 'lifestyle';
  const masterIds: string[] = [];
  for (const m of masters) {
    const id = uid('brand_page', `master:${m.key}`);
    masterIds.push(id);
    const taken = await db.brandPage.findFirst({ where: { slug: m.slug, id: { not: id } }, select: { id: true } });
    await db.brandPage.upsert({
      where: { id },
      create: { id, slug: taken ? `${m.slug}-official` : m.slug, name: m.name, nameKey: nameKey(m.name), kind: 'master', categoryKey: category, bio: m.bio, verified: true },
      update: { kind: 'master', nameKey: nameKey(m.name), verified: true },
    });
  }
  ctx.log('master_pages', masters.length);
  const glow = await db.brandPage.findUnique({ where: { id: uid('brand_page', 'glow-studio') }, select: { id: true } });
  const owner0 = ctx.brands[0];
  if (glow && owner0) {
    await db.brandPage.update({ where: { id: glow.id }, data: { kind: 'branch', parentPageId: masterIds[0] } });
    await db.branchRequest.upsert({
      where: { id: uid('branch_request', 'glow-aurora') },
      create: { id: uid('branch_request', 'glow-aurora'), pageId: glow.id, masterPageId: masterIds[0]!, brandId: owner0.id, message: 'Authorised Aurora retailer since 2021.', status: 'approved', decidedByType: 'admin', decidedById: admin, decidedAt: new Date(ctx.anchor.getTime() - 10 * DAY) },
      update: {},
    });
  }
  const pending = ctx.brands[1];
  if (pending) {
    const page = await db.brandPageAccount.findFirst({ where: { brandId: pending.id, role: 'owner', page: { kind: 'independent' } }, orderBy: { addedAt: 'asc' }, select: { pageId: true } });
    if (page) {
      await db.branchRequest.upsert({
        where: { id: uid('branch_request', 'pending-trailblaze') },
        create: { id: uid('branch_request', 'pending-trailblaze'), pageId: page.pageId, masterPageId: masterIds[1]!, brandId: pending.id, message: 'We are an official Trailblaze dealer in Pune.' },
        update: {},
      });
    }
  }
  ctx.log('branch_requests', 2);
}

async function seedReviews(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const completed = ctx.applications.filter((a) => a.status === 'completed').slice(0, 24);
  let n = 0;
  for (const [i, a] of completed.entries()) {
    const brandId = a.campaign.brand.id;
    const brandUser = a.campaign.brand.owner;
    const created = new Date((a.completedAt ?? ctx.anchor).getTime() + DAY);
    const bothSides = i % 4 !== 3;
    const s = 3 + (i % 3);
    const cScores = { paymentTimeliness: Math.min(5, s + 1), communication: s, briefClarity: Math.min(5, s + (i % 2)) };
    const bScores = { quality: Math.min(5, s + 1), timeliness: s, professionalism: Math.min(5, s + 1) };
    const avg = (o: Record<string, number>) => Math.round((Object.values(o).reduce((x, y) => x + y, 0) / 3) * 100) / 100;
    const weight = a.campaign.budgetPaise ? Math.max(1, Number(a.campaign.budgetPaise) / Math.max(1, a.campaign.slots) / 100_000) : 1;
    const revealedAt = bothSides ? new Date(created.getTime() + 2 * DAY) : null;
    await db.review.upsert({
      where: { applicationId_direction: { applicationId: a.id, direction: 'creator_to_brand' } },
      create: { id: uid('review', `${a.key}:c2b`), applicationId: a.id, direction: 'creator_to_brand', reviewerUserId: a.creator.userId, brandId, creatorId: a.creator.id, scores: cScores, overall: avg(cScores), weight, text: i % 2 ? 'Clear brief and paid on time.' : 'Smooth collaboration, quick replies.', revealedAt, createdAt: created },
      update: {},
    });
    n++;
    if (bothSides) {
      await db.review.upsert({
        where: { applicationId_direction: { applicationId: a.id, direction: 'brand_to_creator' } },
        create: { id: uid('review', `${a.key}:b2c`), applicationId: a.id, direction: 'brand_to_creator', reviewerUserId: brandUser.userId, brandId, creatorId: a.creator.id, scores: bScores, overall: avg(bScores), weight, text: 'Great content, delivered before the deadline.', revealedAt, createdAt: created, ...(i % 5 === 0 ? { replyText: 'Thanks, loved working with you!', replyAt: new Date(created.getTime() + 3 * DAY) } : {}) },
        update: {},
      });
      n++;
    }
  }
  ctx.log('reviews', n);
}

async function seedReports(ctx: DemoCtx, admin: string | null): Promise<void> {
  const { db } = ctx;
  const target = ctx.brands[3] ?? ctx.brands[0];
  const campaign = ctx.campaigns.find((c) => c.status === 'live' && c.brand.id !== target?.id);
  if (!target) return;
  const reporters = ctx.creators.slice(0, 4);
  const now = ctx.anchor.getTime();
  const rows = [
    { key: 'r1', reporter: reporters[0], targetType: 'brand', targetId: target.id, reason: 'non_payment', details: 'Payment pending for 45 days after the reel went live.', status: 'open', ageH: 30 },
    { key: 'r2', reporter: reporters[1], targetType: 'brand', targetId: target.id, reason: 'non_payment', details: 'Same here, no reply on payment.', status: 'open', ageH: 4 },
    { key: 'r3', reporter: reporters[2], targetType: 'campaign', targetId: campaign?.id ?? target.id, reason: 'spam', details: 'Duplicate of another campaign.', status: 'resolved', ageH: 120, outcome: 'dismiss' },
    { key: 'r4', reporter: reporters[3], targetType: 'creator', targetId: ctx.creators[5]?.id ?? reporters[0]!.id, reason: 'fake_followers', details: 'Follower spikes look bought.', status: 'open', ageH: 80 },
  ];
  for (const r of rows) {
    if (!r.reporter) continue;
    const createdAt = new Date(now - r.ageH * 3_600_000);
    const urgent = ['fraud', 'non_payment', 'harassment', 'contact_leak'].includes(r.reason);
    await db.report.upsert({
      where: { id: uid('report', r.key) },
      create: {
        id: uid('report', r.key),
        reporterId: r.reporter.userId,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        priority: urgent ? 'high' : 'normal',
        status: r.status,
        outcome: r.outcome ?? null,
        resolvedById: r.status === 'resolved' ? admin : null,
        resolvedAt: r.status === 'resolved' ? new Date(createdAt.getTime() + 20 * 3_600_000) : null,
        assigneeId: r.key === 'r1' ? admin : null,
        dueAt: new Date(createdAt.getTime() + (urgent ? 24 : 72) * 3_600_000),
        createdAt,
      },
      update: {},
    });
  }
  ctx.log('reports', rows.length);
}

async function seedEnforcement(ctx: DemoCtx, admin: string | null): Promise<void> {
  const { db } = ctx;
  if (!admin) return;
  const brand = ctx.brands[3] ?? ctx.brands[0];
  if (!brand) return;
  const category = (await db.brand.findUniqueOrThrow({ where: { id: brand.id }, select: { categoryKey: true } })).categoryKey;
  const pageId = uid('brand_page', 'shady-outlet');
  await db.brandPage.upsert({
    where: { id: pageId },
    create: { id: pageId, slug: 'discount-outlet-demo', name: 'Discount Outlet Demo', nameKey: nameKey('Discount Outlet Demo'), categoryKey: category, bio: 'Terminated demo page.', status: 'terminated' },
    update: {},
  });
  await db.brandPageAccount.upsert({ where: { pageId_brandId: { pageId, brandId: brand.id } }, create: { pageId, brandId: brand.id, role: 'owner' }, update: {} });
  await db.enforcementAction.upsert({
    where: { id: uid('enforcement', 'outlet-terminate') },
    create: {
      id: uid('enforcement', 'outlet-terminate'),
      targetType: 'page',
      targetId: pageId,
      targetName: 'Discount Outlet Demo',
      action: 'terminate',
      reason: 'Page impersonated an official master brand.',
      status: 'applied',
      createdById: admin,
      appealText: 'We were an authorised reseller and have documents to prove it.',
      appealStatus: 'open',
      appealAt: new Date(ctx.anchor.getTime() - DAY),
      cascade: { campaignsPaused: 0, applicationsNotified: 0, creditsRefunded: 0 },
      appliedAt: new Date(ctx.anchor.getTime() - 3 * DAY),
      createdAt: new Date(ctx.anchor.getTime() - 3 * DAY),
    },
    update: {},
  });
  const creator = ctx.creators[5];
  if (creator) {
    await db.enforcementAction.upsert({
      where: { id: uid('enforcement', 'creator-pending') },
      create: {
        id: uid('enforcement', 'creator-pending'),
        targetType: 'creator',
        targetId: creator.id,
        targetName: creator.name,
        action: 'suspend',
        reason: 'Fake follower report under investigation.',
        status: 'pending_approval',
        requiresSecondApproval: true,
        createdById: admin,
      },
      update: {},
    });
  }
  ctx.log('enforcement_actions', 2);
}

async function seedVerification(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const b = ctx.brands[0];
  const c = ctx.creators[0];
  const snapshot = (tier: string) => ({ tier, eligible: true, criteria: [{ key: 'completedCampaigns', label: 'Completed campaigns', required: 5, actual: 6, met: true }] });
  if (b) {
    await db.verificationCandidate.upsert({ where: { id: uid('verification', `brand:${b.key}`) }, create: { id: uid('verification', `brand:${b.key}`), subjectType: 'brand', subjectId: b.id, tier: 'trusted', snapshot: snapshot('trusted') }, update: {} });
    await db.brand.update({ where: { id: b.id }, data: { tier: 'verified' } });
  }
  if (c) {
    await db.verificationCandidate.upsert({ where: { id: uid('verification', `creator:${c.key}`) }, create: { id: uid('verification', `creator:${c.key}`), subjectType: 'creator', subjectId: c.id, tier: 'pro', snapshot: snapshot('pro') }, update: {} });
    await db.creator.update({ where: { id: c.id }, data: { badgeTier: 'rising' } });
  }
  ctx.log('verification_candidates', 2);
}

export async function seedTrust(ctx: DemoCtx): Promise<void> {
  const admin = await adminId(ctx);
  await seedHierarchy(ctx, admin);
  await seedReviews(ctx);
  await seedReports(ctx, admin);
  await seedEnforcement(ctx, admin);
  await seedVerification(ctx);
}
