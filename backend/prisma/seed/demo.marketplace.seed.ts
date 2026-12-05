import { TIER_RANGES, type ApplicationStatus, type CampaignStatus, type CampaignType, type ContentType, type CreatorTier } from '@velvet/shared';
import {
  APPLICATION_NOTES,
  BASE_CITIES,
  BRAND_NOTIFICATION_TEMPLATES,
  BRAND_TITLES,
  GENERIC_TITLES,
  GUIDELINES,
  MODERATION_SAMPLES,
  NOTIFICATION_TEMPLATES,
  REJECT_REASONS,
} from './demo.data.js';
import {
  DAY_MS,
  addDays,
  addMinutes,
  chunk,
  dateOnly,
  insertChunks,
  istMonthStart,
  json,
  makeRng,
  uid,
  type DemoApplication,
  type DemoBrand,
  type DemoCampaign,
  type DemoCreator,
  type DemoCtx,
  type DemoEvent,
  type Rng,
} from './demo.lib.js';

const TIER_ORDER: CreatorTier[] = ['nano', 'micro', 'macro', 'mega', 'celebrity'];

const STATUS_PLAN: CampaignStatus[] = [
  ...Array<CampaignStatus>(12).fill('live'),
  ...Array<CampaignStatus>(7).fill('completed'),
  ...Array<CampaignStatus>(3).fill('paused'),
  ...Array<CampaignStatus>(3).fill('draft'),
  ...Array<CampaignStatus>(3).fill('pending_review'),
  ...Array<CampaignStatus>(2).fill('cancelled'),
];

const APP_STATUS_WEIGHTS: Partial<Record<CampaignStatus, Array<readonly [ApplicationStatus, number]>>> = {
  live: [
    ['applied', 22], ['under_review', 14], ['shortlisted', 18], ['rejected', 14],
    ['content_submitted', 9], ['live', 11], ['completed', 5], ['withdrawn', 5],
  ],
  completed: [['completed', 55], ['rejected', 22], ['withdrawn', 8], ['under_review', 5]],
  paused: [['applied', 25], ['under_review', 20], ['shortlisted', 20], ['rejected', 20], ['withdrawn', 5], ['content_submitted', 10]],
  cancelled: [['withdrawn', 50], ['rejected', 50]],
};

const APP_COUNT_RANGE: Partial<Record<CampaignStatus, [number, number]>> = {
  live: [6, 13],
  completed: [7, 12],
  paused: [3, 7],
  cancelled: [2, 4],
};

const ACCEPTED = new Set<ApplicationStatus>(['shortlisted', 'content_submitted', 'live', 'completed']);

const EVENT_STATUS: Record<string, ApplicationStatus> = {
  Applied: 'applied',
  'Under review': 'under_review',
  Shortlisted: 'shortlisted',
  Rejected: 'rejected',
  Withdrawn: 'withdrawn',
  'Content submitted': 'content_submitted',
  'Live tracking on': 'live',
  'Metrics collected': 'live',
  Completed: 'completed',
};

const DELIVERABLE_POOL: Record<ContentType, string[]> = {
  reel: ['1 Reel (30-45s)', '2 Reels', '3 Stories', '1 Post', '5 Stories'],
  video: ['1 YouTube video (8-10 min)', '1 Short', '3 Stories', '1 Reel'],
  post: ['2 Posts', '1 Carousel', '4 Stories'],
  story: ['5 Stories', '8 Stories', '1 Highlight'],
  mixed: ['1 Reel', '1 Post', '3 Stories', '1 Short'],
};

const LANGUAGE_WEIGHTS: Array<readonly [string, number]> = [
  ['en', 5], ['hi', 5], ['mr', 2], ['ta', 2], ['te', 2], ['kn', 2], ['bn', 2], ['ml', 1], ['gu', 1], ['pa', 1],
];

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function contentTypeOf(label: string): ContentType | null {
  const l = label.toLowerCase();
  if (l.includes('reel')) return 'reel';
  if (l.includes('story') || l.includes('stories') || l.includes('highlight')) return 'story';
  if (l.includes('video') || l.includes('short')) return 'video';
  if (l.includes('post') || l.includes('carousel')) return 'post';
  return null;
}

function tierRangeFor(type: CampaignType, budget: number, product: number, rng: Rng): CreatorTier[] {
  let pool: CreatorTier[];
  if (type === 'paid') {
    if (budget >= 300_000) pool = ['macro', 'mega', 'celebrity'];
    else if (budget >= 100_000) pool = ['micro', 'macro', 'mega'];
    else if (budget >= 40_000) pool = ['micro', 'macro'];
    else pool = ['nano', 'micro'];
  } else {
    pool = product >= 20_000 ? ['micro', 'macro'] : ['nano', 'micro'];
  }
  if (pool.length > 1 && rng.chance(0.3)) {
    const drop = rng.chance(0.5) ? 0 : pool.length - 1;
    pool = pool.filter((_, i) => i !== drop);
  }
  return pool;
}

function buildCampaigns(ctx: DemoCtx): DemoCampaign[] {
  const rng = makeRng('campaigns');
  const statuses = rng.shuffle(STATUS_PLAN);
  const out: DemoCampaign[] = [];
  const perBrand = new Map<string, number>();
  const anchor = ctx.anchor;
  const categories = ctx.mocks.brands.length ? [...new Set(ctx.creators.map((c) => c.category))] : [];
  const baseCities = BASE_CITIES.map((c) => c.name);
  for (let i = 0; i < 30; i++) {
    const key = `dcmp_${String(i + 1).padStart(2, '0')}`;
    const r = makeRng(`campaign:${key}`);
    const brand = ctx.brands[i % ctx.brands.length] as DemoBrand;
    const j = perBrand.get(brand.key) ?? 0;
    perBrand.set(brand.key, j + 1);
    const titles = BRAND_TITLES[brand.category] ?? GENERIC_TITLES;
    const title = `${brand.name}: ${titles[j % titles.length] as string}`;
    const status = statuses[i] ?? 'live';
    const type: CampaignType = r.chance(0.6) ? 'paid' : 'barter';
    const contentType = r.weighted<ContentType>([['reel', 55], ['post', 15], ['video', 15], ['story', 5], ['mixed', 10]]);
    const budgetRupees = type === 'paid' ? roundTo(Math.exp(r.float(Math.log(15_000), Math.log(600_000))), 5_000) : 0;
    const productRupees = type === 'barter' ? roundTo(Math.exp(r.float(Math.log(2_000), Math.log(45_000))), 500) : 0;
    const slots = type === 'paid' ? r.int(3, 20) : r.int(5, 30);

    let publishedAt: Date | null = null;
    let createdAt: Date;
    let deadline: Date;
    let pausedAt: Date | null = null;
    let closedAt: Date | null = null;
    switch (status) {
      case 'live':
        publishedAt = addDays(anchor, -r.int(10, 45));
        createdAt = addDays(publishedAt, -r.int(2, 7));
        deadline = addDays(anchor, r.int(7, 40));
        break;
      case 'completed':
        publishedAt = addDays(anchor, -r.int(70, 130));
        createdAt = addDays(publishedAt, -r.int(2, 7));
        deadline = addDays(anchor, -r.int(10, 55));
        closedAt = addDays(deadline, r.int(1, 3));
        break;
      case 'paused':
        publishedAt = addDays(anchor, -r.int(15, 40));
        createdAt = addDays(publishedAt, -r.int(2, 7));
        pausedAt = addDays(anchor, -r.int(2, 8));
        deadline = addDays(anchor, r.int(5, 30));
        break;
      case 'draft':
        createdAt = addDays(anchor, -r.int(1, 10));
        deadline = addDays(anchor, r.int(20, 50));
        break;
      case 'pending_review':
        createdAt = addDays(anchor, -r.int(1, 5));
        deadline = addDays(anchor, r.int(30, 60));
        break;
      default:
        publishedAt = addDays(anchor, -r.int(20, 50));
        createdAt = addDays(publishedAt, -r.int(2, 7));
        closedAt = addDays(anchor, -r.int(3, 15));
        deadline = addDays(anchor, r.int(5, 20));
    }

    const tiers = tierRangeFor(type, budgetRupees, productRupees, r);
    const lowest = tiers.reduce((m, t) => (TIER_ORDER.indexOf(t) < TIER_ORDER.indexOf(m) ? t : m), tiers[0] as CreatorTier);
    const languages = [...new Set(Array.from({ length: r.int(1, 3) }, () => r.weighted(LANGUAGE_WEIGHTS)))];
    const anyLocation = r.chance(0.35);
    const criteriaCategory = r.chance(0.75) ? brand.category : r.pick(categories.length ? categories : [brand.category]);
    const labels = r.sample(DELIVERABLE_POOL[contentType], r.int(2, 3));
    const delegated = i % 5 === 1 || i % 7 === 3;
    const managed = delegated && r.chance(0.7);
    out.push({
      key,
      id: uid('demo:campaign', key),
      brand,
      title,
      type,
      contentType,
      status,
      budgetPaise: type === 'paid' ? BigInt(budgetRupees) * 100n : null,
      productValuePaise: type === 'barter' ? BigInt(productRupees) * 100n : null,
      slots,
      creditCost: type === 'paid' ? r.pick([40, 60]) : r.pick([25, 40]),
      deadline: dateOnly(deadline),
      createdAt,
      publishedAt,
      pausedAt,
      closedAt,
      managed,
      criteria: {
        category: criteriaCategory,
        tiers,
        languages,
        locations: anyLocation ? [] : r.sample(baseCities.slice(0, 10), r.int(2, 5)),
        anyLocation,
        minEngagement: r.pick([null, 3, 4, 5]),
        minFollowers: r.chance(0.4) ? TIER_RANGES[lowest].min : null,
      },
      deliverables: labels.map((label) => ({ label, contentType: contentTypeOf(label), quantity: Number.parseInt(label, 10) || null })),
      guidelines: r.pick(GUIDELINES),
      delegation: delegated
        ? {
            delegateToVelvet: managed,
            autoApprove: r.chance(0.5),
            minEngagement: r.pick([3, 4, 5]),
            minFollowers: r.pick([5_000, 10_000, 25_000, 50_000]),
            minTrustScore: r.pick([60, 70, 80]),
          }
        : null,
    });
  }
  return out;
}

function pathFor(status: ApplicationStatus, rng: Rng): string[] {
  const reviewed = rng.chance(0.75);
  switch (status) {
    case 'applied':
      return ['Applied'];
    case 'under_review':
      return ['Applied', 'Under review'];
    case 'shortlisted':
      return ['Applied', 'Under review', 'Shortlisted'];
    case 'rejected':
      return reviewed ? ['Applied', 'Under review', 'Rejected'] : ['Applied', 'Rejected'];
    case 'withdrawn':
      return reviewed ? ['Applied', 'Under review', 'Withdrawn'] : ['Applied', 'Withdrawn'];
    case 'content_submitted':
      return ['Applied', 'Under review', 'Shortlisted', 'Content submitted'];
    case 'live':
      return ['Applied', 'Under review', 'Shortlisted', 'Content submitted', 'Live tracking on'];
    default:
      return ['Applied', 'Under review', 'Shortlisted', 'Content submitted', 'Live tracking on', 'Metrics collected', 'Completed'];
  }
}

const GAP_RANGE: Record<string, [number, number]> = {
  'Under review': [0.3, 2],
  Shortlisted: [0.5, 4],
  Rejected: [0.5, 4],
  Withdrawn: [0.5, 6],
  'Content submitted': [3, 12],
  'Live tracking on': [0.1, 1],
  'Metrics collected': [5, 14],
  Completed: [1, 4],
};

function eligibilityScore(c: DemoCreator, camp: DemoCampaign): number {
  let s = 1;
  if (camp.criteria.category && c.category === camp.criteria.category) s += 3;
  if (camp.criteria.tiers.includes(c.tier)) s += 2;
  if (camp.criteria.languages.some((l) => c.languages.includes(l))) s += 1.5;
  if (camp.criteria.minEngagement !== null && c.engagement >= camp.criteria.minEngagement) s += 1;
  if (!camp.criteria.anyLocation && camp.criteria.locations.includes(c.city)) s += 1;
  return s;
}

function buildApplications(ctx: DemoCtx): DemoApplication[] {
  const out: DemoApplication[] = [];
  const active = ctx.creators.filter((c) => c.accountStatus === 'active');
  const anchor = ctx.anchor;
  for (const camp of ctx.campaigns) {
    const weights = APP_STATUS_WEIGHTS[camp.status];
    const range = APP_COUNT_RANGE[camp.status];
    if (!weights || !range) continue;
    const r = makeRng(`applications:${camp.key}`);
    const n = r.int(range[0], range[1]);
    const ranked = active
      .map((c) => ({ c, k: eligibilityScore(c, camp) * (0.3 + r.next()) }))
      .sort((a, b) => b.k - a.k)
      .slice(0, n)
      .map((x) => x.c);
    let accepted = 0;
    const manager = camp.brand.members.find((m) => m.role === 'campaign_manager') ?? camp.brand.owner;
    for (const creator of ranked) {
      let status = r.weighted(weights);
      if (ACCEPTED.has(status)) {
        if (accepted >= camp.slots) status = 'rejected';
        else accepted++;
      }
      const path = pathFor(status, r);
      const gaps = path.map((step) => {
        const g = GAP_RANGE[step];
        return g ? r.float(g[0], g[1]) : 0;
      });
      const total = gaps.reduce((s, g) => s + g, 0);
      const earliest = (camp.publishedAt ?? camp.createdAt).getTime();
      const limit = (camp.status === 'completed' ? (camp.closedAt ?? anchor) : anchor).getTime() - 0.2 * DAY_MS;
      const latestStart = limit - total * DAY_MS;
      let start: number;
      let scale = 1;
      if (latestStart <= earliest) {
        start = earliest;
        scale = total > 0 ? Math.max(0.05, (limit - earliest) / (total * DAY_MS)) : 1;
      } else {
        start = earliest + r.next() * (latestStart - earliest);
      }
      const autoApproved = !!camp.delegation?.autoApprove && ACCEPTED.has(status) && r.chance(0.5);
      let cursor = start;
      const events: DemoEvent[] = path.map((step, idx) => {
        cursor += (gaps[idx] ?? 0) * scale * DAY_MS;
        const decision = step === 'Shortlisted' || step === 'Rejected';
        let actorType: DemoEvent['actorType'] = 'system';
        let actorId: string | null = null;
        if (step === 'Applied' || step === 'Content submitted' || step === 'Withdrawn') {
          actorType = 'creator';
          actorId = creator.userId;
        } else if (decision && !autoApproved) {
          if (camp.managed) {
            actorType = 'admin';
            actorId = ctx.staff['execution']?.userId ?? null;
          } else {
            actorType = 'brand_member';
            actorId = manager.userId;
          }
        }
        return {
          event: step,
          status: EVENT_STATUS[step] ?? null,
          at: new Date(Math.round(cursor)),
          actorType,
          actorId,
          note: decision && autoApproved && step === 'Shortlisted' ? 'Auto-approved by delegation rules' : null,
        };
      });
      const decided = events.find((e) => e.event === 'Shortlisted' || e.event === 'Rejected') ?? null;
      const submitted = events.find((e) => e.event === 'Content submitted') ?? null;
      const completed = events.find((e) => e.event === 'Completed') ?? null;
      const withdrawn = events.find((e) => e.event === 'Withdrawn') ?? null;
      const hasLink = status === 'content_submitted' || status === 'live' || status === 'completed';
      const useYoutube = camp.contentType === 'video' && creator.ytUsername !== null;
      const code = r.hex(11);
      const key = `${camp.key}:${creator.key}`;
      out.push({
        key,
        id: uid('demo:application', key),
        campaign: camp,
        creator,
        status,
        appliedAt: (events[0] as DemoEvent).at,
        decidedAt: decided?.at ?? null,
        decidedById: decided && decided.actorType === 'brand_member' ? decided.actorId : null,
        completedAt: completed?.at ?? null,
        withdrawnAt: withdrawn?.at ?? null,
        autoApproved,
        note: r.chance(0.6) ? r.pick(APPLICATION_NOTES) : null,
        reason: status === 'rejected' ? r.pick(REJECT_REASONS) : status === 'withdrawn' ? 'Schedule conflict with another shoot.' : null,
        liveLink: hasLink ? (useYoutube ? `https://www.youtube.com/watch?v=${code}` : `https://www.instagram.com/reel/${code}/`) : null,
        postedAt: hasLink && submitted ? new Date(submitted.at.getTime() - 0.15 * DAY_MS) : null,
        creditCost: camp.creditCost,
        events,
      });
    }
  }
  return out;
}

async function persistCampaigns(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const counts = new Map<string, { applicants: number; filled: number }>();
  for (const a of ctx.applications) {
    const c = counts.get(a.campaign.key) ?? { applicants: 0, filled: 0 };
    c.applicants++;
    if (ACCEPTED.has(a.status)) c.filled++;
    counts.set(a.campaign.key, c);
  }
  for (const c of ctx.campaigns) {
    const cnt = counts.get(c.key) ?? { applicants: 0, filled: 0 };
    const data = {
      brandId: c.brand.id,
      title: c.title,
      coverUrl: `https://picsum.photos/seed/${c.key}/800/450`,
      type: c.type,
      contentType: c.contentType,
      budgetPaise: c.budgetPaise,
      productValuePaise: c.productValuePaise,
      slots: c.slots,
      slotsFilled: Math.min(cnt.filled, c.slots),
      applicantsCount: cnt.applicants,
      deadline: c.deadline,
      guidelines: c.guidelines,
      status: c.status,
      creditCost: c.creditCost,
      managedByVelvet: c.managed,
      createdById: c.brand.owner.userId,
      publishedAt: c.publishedAt,
      pausedAt: c.pausedAt,
      closedAt: c.closedAt,
    };
    await db.campaign.upsert({ where: { id: c.id }, create: { id: c.id, createdAt: c.createdAt, ...data }, update: data });

    await db.campaignDeliverable.deleteMany({ where: { campaignId: c.id } });
    await db.campaignDeliverable.createMany({
      data: c.deliverables.map((d, position) => ({
        id: uid('demo:campaign_deliverable', `${c.key}:${position}`),
        campaignId: c.id,
        label: d.label,
        contentType: d.contentType,
        quantity: d.quantity,
        position,
      })),
    });

    const criteria = { categoryKey: c.criteria.category, minEngagement: c.criteria.minEngagement, minFollowers: c.criteria.minFollowers, anyLocation: c.criteria.anyLocation };
    await db.campaignCriteria.upsert({ where: { campaignId: c.id }, create: { campaignId: c.id, ...criteria }, update: criteria });
    await db.campaignCriteriaTier.deleteMany({ where: { campaignId: c.id } });
    await db.campaignCriteriaTier.createMany({ data: c.criteria.tiers.map((tier) => ({ campaignId: c.id, tier })), skipDuplicates: true });
    await db.campaignCriteriaLanguage.deleteMany({ where: { campaignId: c.id } });
    await db.campaignCriteriaLanguage.createMany({ data: c.criteria.languages.map((languageCode) => ({ campaignId: c.id, languageCode })), skipDuplicates: true });
    await db.campaignCriteriaLocation.deleteMany({ where: { campaignId: c.id } });
    await db.campaignCriteriaLocation.createMany({ data: c.criteria.locations.map((cityName) => ({ campaignId: c.id, cityName })), skipDuplicates: true });

    const rule = c.delegation ?? { delegateToVelvet: false, autoApprove: false, minEngagement: null, minFollowers: null, minTrustScore: null };
    await db.delegationRule.upsert({
      where: { campaignId: c.id },
      create: { campaignId: c.id, ...rule, updatedById: c.brand.owner.userId },
      update: { ...rule, updatedById: c.brand.owner.userId },
    });
  }
  ctx.log('campaigns', ctx.campaigns.length);
  ctx.log('delegation_rules', ctx.campaigns.filter((c) => c.delegation).length);
}

async function persistApplications(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const apps = ctx.applications;
  for (const a of apps) {
    const data = {
      status: a.status,
      note: a.note,
      creditCost: a.creditCost,
      reason: a.reason,
      liveLink: a.liveLink,
      autoApproved: a.autoApproved,
      appliedAt: a.appliedAt,
      decidedAt: a.decidedAt,
      decidedById: a.decidedById,
      withdrawnAt: a.withdrawnAt,
      completedAt: a.completedAt,
    };
    await db.application.upsert({
      where: { campaignId_creatorId: { campaignId: a.campaign.id, creatorId: a.creator.id } },
      create: { id: a.id, campaignId: a.campaign.id, creatorId: a.creator.id, ...data },
      update: data,
    });
  }
  const ids = apps.map((a) => a.id);
  for (const part of chunk(ids, 500)) {
    await db.applicationEvent.deleteMany({ where: { applicationId: { in: part } } });
    await db.applicationSubmission.deleteMany({ where: { applicationId: { in: part } } });
  }
  const events = apps.flatMap((a) =>
    a.events.map((e, i) => ({
      id: uid('demo:application_event', `${a.key}:${i}`),
      applicationId: a.id,
      event: e.event,
      status: e.status,
      note: e.note,
      actorId: e.actorId,
      actorType: e.actorType,
      at: e.at,
    })),
  );
  await insertChunks(events, 1000, (batch) => db.applicationEvent.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('applications', apps.length);
  ctx.log('application_events', events.length);

  const submissions: Array<{
    id: string;
    applicationId: string;
    url: string;
    caption: string;
    status: 'pending' | 'accepted' | 'rejected';
    reviewNote: string | null;
    reviewedById: string | null;
    createdAt: Date;
    reviewedAt: Date | null;
  }> = [];
  for (const a of apps) {
    if (!a.liveLink || !a.postedAt) continue;
    const r = makeRng(`submission:${a.key}`);
    const manager = a.campaign.brand.members.find((m) => m.role === 'campaign_manager') ?? a.campaign.brand.owner;
    const caption = `${a.campaign.title} ${r.pick(['#collab', '#ad', '#sponsored'])} #${a.creator.category}`;
    if (a.status !== 'content_submitted' && r.chance(0.12)) {
      submissions.push({
        id: uid('demo:submission', `${a.key}:0`),
        applicationId: a.id,
        url: `${a.liveLink}?draft=1`,
        caption,
        status: 'rejected',
        reviewNote: 'Brand mention missing in the first line of the caption.',
        reviewedById: manager.userId,
        createdAt: addMinutes(a.postedAt, -60 * 30),
        reviewedAt: addMinutes(a.postedAt, -60 * 20),
      });
    }
    const accepted = a.status !== 'content_submitted';
    submissions.push({
      id: uid('demo:submission', `${a.key}:1`),
      applicationId: a.id,
      url: a.liveLink,
      caption,
      status: accepted ? 'accepted' : 'pending',
      reviewNote: null,
      reviewedById: accepted ? manager.userId : null,
      createdAt: a.postedAt,
      reviewedAt: accepted ? addMinutes(a.postedAt, 240) : null,
    });
  }
  await insertChunks(submissions, 500, (batch) => db.applicationSubmission.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('application_submissions', submissions.length);
}

interface LedgerPlan {
  key: string;
  at: Date;
  delta: number;
  reason: 'monthly_free' | 'application_spend' | 'refund' | 'admin_adjust' | 'bonus';
  label: string;
  applicationId: string | null;
  actorId: string | null;
}

async function seedCredits(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const monthly = ctx.config.get('MONTHLY_FREE_CREDITS') || 100;
  const periodStart = istMonthStart(ctx.anchor, 0);
  const resetsOn = istMonthStart(ctx.anchor, 1);
  const appsByCreator = new Map<string, DemoApplication[]>();
  for (const a of ctx.applications) {
    const list = appsByCreator.get(a.creator.key) ?? [];
    list.push(a);
    appsByCreator.set(a.creator.key, list);
  }
  let rows = 0;
  for (const [idx, creator] of ctx.creators.entries()) {
    if (creator.accountStatus === 'pending') continue;
    const r = makeRng(`credits:${creator.key}`);
    const plan: LedgerPlan[] = [];
    for (const offset of [-2, -1, 0]) {
      const at = istMonthStart(ctx.anchor, offset);
      if (at.getTime() < creator.createdAt.getTime() - 31 * DAY_MS) continue;
      const stamp = `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, '0')}`;
      plan.push({ key: `monthly:${stamp}`, at: addMinutes(at, 5), delta: monthly, reason: 'monthly_free', label: 'Monthly free allocation', applicationId: null, actorId: null });
    }
    for (const a of appsByCreator.get(creator.key) ?? []) {
      plan.push({ key: `app:${a.key}`, at: a.appliedAt, delta: -a.creditCost, reason: 'application_spend', label: `Applied: ${a.campaign.title}`, applicationId: a.id, actorId: null });
      if (a.campaign.status === 'cancelled' && a.campaign.closedAt) {
        plan.push({ key: `refund:${a.key}`, at: addMinutes(a.campaign.closedAt, 30), delta: a.creditCost, reason: 'refund', label: `Refund: ${a.campaign.title} was cancelled`, applicationId: a.id, actorId: null });
      }
    }
    if (idx % 6 === 2) plan.push({ key: 'bonus:welcome', at: addDays(creator.createdAt, 1), delta: 50, reason: 'bonus', label: 'Bonus credits', applicationId: null, actorId: null });
    if (idx % 11 === 4) plan.push({ key: 'adjust:support', at: addDays(ctx.anchor, -r.int(3, 20)), delta: 25, reason: 'admin_adjust', label: 'Support adjustment', applicationId: null, actorId: ctx.staff['creator_support']?.userId ?? null });
    plan.sort((x, y) => x.at.getTime() - y.at.getTime());

    const wallet = await db.creditWallet.upsert({
      where: { creatorId: creator.id },
      create: { id: uid('demo:credit_wallet', creator.key), creatorId: creator.id, balance: 0, monthlyFree: monthly, usedThisMonth: 0, periodStart, resetsOn },
      update: {},
    });
    const prior = await db.creditLedger.aggregate({ _sum: { delta: true }, where: { walletId: wallet.id, idempotencyKey: { startsWith: 'demo:' } } });
    const base = wallet.balance - (prior._sum.delta ?? 0);

    let running = base;
    const finalRows: Array<LedgerPlan & { balanceAfter: number }> = [];
    for (const p of plan) {
      if (p.delta < 0 && running + p.delta < 0) {
        running += 100;
        finalRows.push({ key: `topup:${p.key}`, at: addMinutes(p.at, -1), delta: 100, reason: 'bonus', label: 'Bonus credits', applicationId: null, actorId: null, balanceAfter: running });
      }
      running += p.delta;
      finalRows.push({ ...p, balanceAfter: running });
    }
    await insertChunks(finalRows, 500, (batch) =>
      db.creditLedger.createMany({
        data: batch.map((p) => ({
          id: uid('demo:credit_ledger', `${creator.key}:${p.key}`),
          walletId: wallet.id,
          delta: p.delta,
          reason: p.reason,
          label: p.label,
          balanceAfter: p.balanceAfter,
          applicationId: p.applicationId,
          idempotencyKey: `demo:${creator.key}:${p.key}`,
          actorId: p.actorId,
          createdAt: p.at,
        })),
        skipDuplicates: true,
      }),
    );
    rows += finalRows.length;
    const after = await db.creditLedger.aggregate({ _sum: { delta: true }, where: { walletId: wallet.id, idempotencyKey: { startsWith: 'demo:' } } });
    const used = finalRows.filter((p) => p.reason === 'application_spend' && p.at.getTime() >= periodStart.getTime()).reduce((s, p) => s - p.delta, 0);
    await db.creditWallet.update({
      where: { id: wallet.id },
      data: { balance: Math.max(0, base + (after._sum.delta ?? 0)), usedThisMonth: Math.max(wallet.usedThisMonth, used), version: { increment: 1 } },
    });
  }
  ctx.log('credit_ledger', rows);
}

async function seedNotifications(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const rows: Array<{ id: string; userId: string; type: 'shortlisted' | 'rejected' | 'payout' | 'credits' | 'new_campaign' | 'reminder' | 'applicant' | 'invoice' | 'report' | 'kyc' | 'system'; title: string; body: string; deepLink: string | null; data: object; readAt: Date | null; createdAt: Date }> = [];
  const push = (key: string, userId: string, type: (typeof rows)[number]['type'], title: string, body: string, deepLink: string | null, at: Date, data: object = {}): void => {
    const old = ctx.anchor.getTime() - at.getTime() > 3 * DAY_MS;
    const r = makeRng(`notif:${key}`);
    rows.push({ id: uid('demo:notification', key), userId, type, title, body, deepLink, data, readAt: old && r.chance(0.7) ? addMinutes(at, r.int(5, 600)) : null, createdAt: at });
  };
  const byCreator = new Map<string, DemoApplication[]>();
  for (const a of ctx.applications) {
    const l = byCreator.get(a.creator.key) ?? [];
    l.push(a);
    byCreator.set(a.creator.key, l);
  }
  for (const c of ctx.creators) {
    if (c.accountStatus === 'pending') {
      const sys = NOTIFICATION_TEMPLATES['system']?.[0];
      if (sys) push(`${c.key}:welcome`, c.userId, 'system', sys.title, sys.body, sys.deepLink, addDays(ctx.anchor, -2));
      continue;
    }
    const apps = (byCreator.get(c.key) ?? []).sort((x, y) => y.appliedAt.getTime() - x.appliedAt.getTime()).slice(0, 5);
    for (const a of apps) {
      if (a.status === 'rejected' && a.decidedAt) {
        push(`${c.key}:rej:${a.key}`, c.userId, 'rejected', 'Application update', `${a.campaign.brand.name} chose other creators for "${a.campaign.title}".`, '/applications', a.decidedAt, { applicationId: a.id });
      } else if (ACCEPTED.has(a.status) && a.decidedAt) {
        push(`${c.key}:sl:${a.key}`, c.userId, 'shortlisted', 'You have been shortlisted', `${a.campaign.brand.name} shortlisted you for "${a.campaign.title}".`, '/applications', a.decidedAt, { applicationId: a.id });
      }
      if (a.status === 'shortlisted') push(`${c.key}:rem:${a.key}`, c.userId, 'reminder', 'Post your content', `Submit the live link for "${a.campaign.title}" to start tracking.`, '/applications', addDays(ctx.anchor, -1), { applicationId: a.id });
    }
    push(`${c.key}:credits`, c.userId, 'credits', 'Monthly credits added', 'Your free monthly credits have been added.', '/credits', addMinutes(istMonthStart(ctx.anchor, 0), 10));
    if (c.kycStatus === 'verified' || c.kycStatus === 'rejected') {
      push(`${c.key}:kyc`, c.userId, 'kyc', c.kycStatus === 'verified' ? 'KYC verified' : 'KYC needs attention', c.kycStatus === 'verified' ? 'Your KYC documents are verified. Payouts are enabled.' : 'One of your KYC documents was rejected. Please re-upload.', '/kyc', addDays(ctx.anchor, -6));
    }
    const live = ctx.campaigns.filter((k) => k.status === 'live' && k.criteria.category === c.category).slice(0, 1);
    for (const k of live) push(`${c.key}:newc:${k.key}`, c.userId, 'new_campaign', 'New campaign matches you', `${k.brand.name} just opened "${k.title}".`, '/campaigns', addDays(ctx.anchor, -1), { campaignId: k.id });
  }
  for (const b of ctx.brands) {
    const live = ctx.campaigns.filter((k) => k.brand.key === b.key && k.status === 'live');
    const applicants = new Map<string, number>();
    for (const a of ctx.applications) if (a.campaign.brand.key === b.key && a.status === 'applied') applicants.set(a.campaign.key, (applicants.get(a.campaign.key) ?? 0) + 1);
    for (const k of live.slice(0, 2)) {
      push(`${b.key}:appl:${k.key}`, b.owner.userId, 'applicant', 'New applicants', `${applicants.get(k.key) ?? 1} creators are waiting for review on "${k.title}".`, '/campaigns', addDays(ctx.anchor, -1), { campaignId: k.id });
    }
    for (const [i, t] of BRAND_NOTIFICATION_TEMPLATES.entries()) {
      if (t.type === 'applicant') continue;
      push(`${b.key}:tpl:${i}`, b.owner.userId, t.type as (typeof rows)[number]['type'], t.title, t.body, t.deepLink, addDays(ctx.anchor, -(i + 2)));
    }
  }
  await insertChunks(rows, 500, (batch) =>
    db.notification.createMany({ data: batch.map((n) => ({ ...n, data: json(n.data) })), skipDuplicates: true }),
  );
  ctx.log('notifications', rows.length);
}

async function seedCampaignRequests(ctx: DemoCtx): Promise<Map<string, string>> {
  const { db } = ctx;
  const briefs = [
    'We want 15 beauty creators for a festive skincare launch across metro cities.',
    'Looking for a long-form review series for our new product line. Budget around 3 lakh.',
    'Need barter creators for a weekend food festival in Pune. 20 slots.',
    'Plan a two-week fitness challenge with 10 micro creators and weekly reporting.',
    'Travel creators for a monsoon getaway campaign, 5 destinations.',
    'Back to school campaign with parenting creators, Hindi and Marathi preferred.',
    'Tech unboxing series with 8 creators, deliver within 10 days of dispatch.',
    'Launch week buzz for an EV scooter, city ride reels in 6 cities.',
  ];
  const statuses: Array<'new' | 'in_progress' | 'converted' | 'rejected'> = ['new', 'in_progress', 'converted', 'rejected', 'new', 'converted', 'in_progress', 'new'];
  const used = new Set<string>();
  const result = new Map<string, string>();
  let n = 0;
  for (const [i, brief] of briefs.entries()) {
    const brand = ctx.brands[i % ctx.brands.length] as DemoBrand;
    const id = uid('demo:campaign_request', `req_${i + 1}`);
    const status = statuses[i] ?? 'new';
    let campaignId: string | null = null;
    if (status === 'converted') {
      const target = ctx.campaigns.find((c) => c.brand.key === brand.key && !used.has(c.id) && (c.status === 'live' || c.status === 'pending_review' || c.status === 'completed'));
      if (target) {
        campaignId = target.id;
        used.add(target.id);
      }
    }
    const requester = brand.members.find((m) => m.role === 'campaign_manager') ?? brand.owner;
    const handled = status === 'new' ? null : (ctx.staff['campaign_support']?.userId ?? null);
    const data = {
      brandId: brand.id,
      requestedById: requester.userId,
      brief,
      status: (status === 'converted' && !campaignId ? 'in_progress' : status) as typeof status,
      campaignId,
      handledById: handled,
      note: status === 'rejected' ? 'Budget below minimum for the requested creator tier.' : status === 'converted' ? 'Converted into a managed campaign.' : null,
    };
    const createdAt = addDays(ctx.anchor, -(i * 3 + 2));
    await db.campaignRequest.upsert({ where: { id }, create: { id, createdAt, ...data }, update: data });
    result.set(`req_${i + 1}`, id);
    if (campaignId) await db.campaign.update({ where: { id: campaignId }, data: { managedByVelvet: true } });
    n++;
  }
  ctx.log('campaign_requests', n);
  return result;
}

async function seedBlocks(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const r = makeRng('blocks');
  const active = ctx.creators.filter((c) => c.accountStatus === 'active');
  const reasons = ['Missed two consecutive deadlines.', 'Content did not match the agreed brief.', 'Unprofessional communication with the team.'];
  const brandRows = r.sample(active, 6).map((c, i) => ({ brandId: (ctx.brands[i % ctx.brands.length] as DemoBrand).id, creatorId: c.id, reason: r.pick(reasons) }));
  await db.brandBlockedCreator.createMany({ data: brandRows, skipDuplicates: true });
  const creatorRows = r.sample(active, 6).map((c, i) => ({ creatorId: c.id, brandId: (ctx.brands[(i * 3 + 1) % ctx.brands.length] as DemoBrand).id }));
  await db.creatorBlockedBrand.createMany({ data: creatorRows, skipDuplicates: true });
  ctx.log('blocked_lists', brandRows.length + creatorRows.length);
}

async function seedModeration(ctx: DemoCtx, requestIds: Map<string, string>): Promise<void> {
  const { db, crypto } = ctx;
  const r = makeRng('moderation');
  const statuses = ['pending', 'pending', 'masked', 'allowed', 'struck', 'masked', 'pending', 'struck', 'allowed', 'masked', 'pending', 'masked'] as const;
  const kinds: Record<string, string> = { phone: 'contact_sharing', email: 'contact_sharing', payment_handle: 'off_platform_payment', social_link: 'contact_sharing', abuse: 'abusive_language' };
  const withNotes = ctx.applications.filter((a) => a.note);
  const submissions = ctx.applications.filter((a) => a.liveLink);
  const creatorByUser = new Map(ctx.creators.map((c) => [c.userId, c]));
  const strikes = new Map<string, { count: number; flags: Set<string> }>();
  let items = 0;
  let violations = 0;
  for (let i = 0; i < 12; i++) {
    const sample = MODERATION_SAMPLES[i % MODERATION_SAMPLES.length] as (typeof MODERATION_SAMPLES)[number];
    const status = statuses[i] ?? 'pending';
    let entityId: string;
    let userId: string;
    if (sample.entity === 'application') {
      const a = withNotes[(i * 7) % Math.max(1, withNotes.length)] ?? (ctx.applications[0] as DemoApplication);
      entityId = a.id;
      userId = a.creator.userId;
    } else if (sample.entity === 'campaign') {
      const c = ctx.campaigns[(i * 3) % ctx.campaigns.length] as DemoCampaign;
      entityId = c.id;
      userId = c.brand.owner.userId;
    } else if (sample.entity === 'campaign_request') {
      entityId = requestIds.get(`req_${(i % 8) + 1}`) ?? uid('demo:campaign_request', 'req_1');
      userId = (ctx.brands[i % ctx.brands.length] as DemoBrand).owner.userId;
    } else {
      const a = submissions[(i * 5) % Math.max(1, submissions.length)] ?? (ctx.applications[0] as DemoApplication);
      entityId = uid('demo:submission', `${a.key}:1`);
      userId = a.creator.userId;
    }
    const id = uid('demo:moderation_item', `mod_${i + 1}`);
    const existing = await db.moderationItem.findUnique({ where: { id }, select: { id: true } });
    const decided = status !== 'pending';
    const reviewer = ctx.staff['compliance']?.userId ?? ctx.staff['creator_approval']?.userId ?? null;
    const createdAt = addDays(ctx.anchor, -r.int(1, 25));
    const base = {
      entityType: sample.entity,
      entityId,
      field: sample.field,
      userId,
      masked: sample.masked,
      detectors: json({ rules: sample.rules, version: 'rules-v1', matches: sample.rules.length }),
      score: r.int(45, 97),
      status,
      action: decided ? (status === 'allowed' ? 'allow' : status === 'struck' ? 'strike' : 'mask') : null,
      reviewerId: decided ? reviewer : null,
      decidedAt: decided ? addDays(createdAt, 1) : null,
    };
    if (existing) {
      await db.moderationItem.update({ where: { id }, data: base });
    } else {
      await db.moderationItem.create({ data: { id, createdAt, originalEnc: await crypto.encrypt(sample.original), ...base } });
    }
    items++;

    if (status === 'struck' || status === 'masked') {
      const vid = uid('demo:violation', `viol_${i + 1}`);
      const kind = kinds[sample.rules[0] as string] ?? 'policy';
      const strike = status === 'struck' ? 1 : 0;
      const vdata = {
        userId,
        moderationItemId: id,
        kind,
        strike,
        note: status === 'struck' ? 'Strike applied after review.' : 'Content masked, warning issued.',
        createdById: reviewer,
        expiresAt: addDays(createdAt, 180),
      };
      await db.userViolation.upsert({ where: { id: vid }, create: { id: vid, createdAt: addDays(createdAt, 1), ...vdata }, update: vdata });
      violations++;
      const creator = creatorByUser.get(userId);
      if (creator) {
        const s = strikes.get(creator.id) ?? { count: 0, flags: new Set<string>() };
        s.count += strike;
        s.flags.add(kind);
        strikes.set(creator.id, s);
      }
    }
  }
  for (const [creatorId, s] of strikes) {
    await db.creator.update({ where: { id: creatorId }, data: { strikes: s.count, flags: [...s.flags] } });
  }
  ctx.log('moderation_items', items);
  ctx.log('user_violations', violations);
}

export async function seedMarketplace(ctx: DemoCtx): Promise<void> {
  ctx.campaigns = buildCampaigns(ctx);
  ctx.applications = buildApplications(ctx);
  await persistCampaigns(ctx);
  await persistApplications(ctx);
  await seedCredits(ctx);
  await seedNotifications(ctx);
  const requestIds = await seedCampaignRequests(ctx);
  await seedBlocks(ctx);
  await seedModeration(ctx, requestIds);
}
