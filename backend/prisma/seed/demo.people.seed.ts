import { createHash } from 'node:crypto';
import { ADMIN_ROLES, BRAND_ROLES, trustBandFor, type BrandRole, type CreatorTier, type KycStatus } from '@velvet/shared';
import { maskEmail, maskPhone } from '../../src/common/mask.js';
import {
  BASE_CITIES,
  CITY_WEIGHTS,
  EXTRA_CITIES,
  EXTRA_CREATOR_CATEGORIES,
  EXTRA_TIER_PLAN,
  FIRST_NAMES,
  HANDLE_SUFFIX,
  LANGUAGE_NAME_TO_CODE,
  LAST_NAMES,
  STATE_CODES,
  STATE_LANGUAGES,
} from './demo.data.js';
import {
  addDays,
  clamp,
  json,
  makeRng,
  slug,
  uid,
  type DemoBrand,
  type DemoCreator,
  type DemoCtx,
  type DemoMember,
  type DemoStaff,
  type Rng,
} from './demo.lib.js';

const STAFF_TITLES: Record<string, { name: string; title: string; department: string }> = {
  super_admin: { name: 'Demo Super Admin', title: 'Platform owner', department: 'Platform' },
  brand_onboarding: { name: 'Demo Brand Onboarding', title: 'Brand onboarding lead', department: 'Brand success' },
  creator_onboarding: { name: 'Demo Creator Onboarding', title: 'Creator onboarding associate', department: 'Creator success' },
  campaign_support: { name: 'Demo Campaign Support', title: 'Campaign support manager', department: 'Operations' },
  creator_support: { name: 'Demo Creator Support', title: 'Creator support executive', department: 'Creator success' },
  creator_approval: { name: 'Demo Creator Approval', title: 'Creator quality reviewer', department: 'Trust and safety' },
  execution: { name: 'Demo Execution', title: 'Campaign execution manager', department: 'Operations' },
  finance: { name: 'Demo Finance', title: 'Finance controller', department: 'Finance' },
  compliance: { name: 'Demo Compliance', title: 'Compliance and privacy officer', department: 'Legal' },
};

const BRAND_MEMBER_NAMES: Array<[string, string]> = [
  ['Meera', 'Kulkarni'], ['Rohan', 'Bhatt'], ['Tanya', 'Menon'], ['Vikas', 'Saxena'],
  ['Sneha', 'Pillai'], ['Aman', 'Chopra'], ['Ritu', 'Desai'], ['Dhruv', 'Nair'],
  ['Pooja', 'Iyer'], ['Sameer', 'Khan'], ['Nidhi', 'Jain'], ['Karthik', 'Reddy'],
  ['Alisha', 'Gill'], ['Yash', 'Thakur'], ['Mitali', 'Dutta'], ['Gaurav', 'Sethi'],
  ['Preeti', 'Varma'], ['Imran', 'Shah'], ['Lavanya', 'Hegde'], ['Siddhi', 'Patel'],
  ['Bhavesh', 'Trivedi'], ['Anita', 'Mishra'], ['Rajat', 'Yadav'], ['Swati', 'Sinha'],
  ['Harini', 'Fernandes'], ['Naveen', 'Kapoor'], ['Jasleen', 'Agarwal'], ['Tushar', 'Banerjee'],
];

const BRAND_ABOUT: Record<string, string> = {
  beauty: 'Dermatologist-backed skincare and colour cosmetics made for Indian skin tones.',
  fashion: 'Direct-to-consumer menswear and womenswear with a focus on everyday comfort.',
  automotive: 'Electric two-wheelers built for city commutes with swappable batteries.',
  food: 'Fast-casual bowls and meal kits delivered across metro cities.',
  fitness: 'Connected fitness bands, supplements and studio memberships.',
  tech: 'Affordable audio, wearables and laptop accessories for creators and students.',
  travel: 'Curated weekend getaways and small-group trips across India.',
  parenting: 'Baby care, toddler nutrition and learning toys designed with paediatricians.',
};

const STREETS = ['MG Road', 'Park Street', 'Linking Road', 'Brigade Road', 'Anna Salai', 'Banjara Hills', 'FC Road', 'CG Road'];

function logUniform(rng: Rng, min: number, max: number): number {
  return Math.round(Math.exp(rng.float(Math.log(min), Math.log(max))));
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

const TIER_FOLLOWERS: Record<CreatorTier, [number, number]> = {
  nano: [1_200, 9_800],
  micro: [10_500, 98_000],
  macro: [105_000, 480_000],
  mega: [520_000, 980_000],
  celebrity: [1_050_000, 6_500_000],
};

const TIER_ENGAGEMENT: Record<CreatorTier, [number, number]> = {
  nano: [5.5, 9.5],
  micro: [3.8, 7.2],
  macro: [2.8, 5.2],
  mega: [2.0, 4.2],
  celebrity: [1.4, 3.0],
};

const TIER_VIEW_RATIO: Record<CreatorTier, [number, number]> = {
  nano: [0.35, 0.8],
  micro: [0.25, 0.55],
  macro: [0.18, 0.4],
  mega: [0.12, 0.3],
  celebrity: [0.08, 0.2],
};

const TIER_RATE: Record<CreatorTier, [number, number]> = {
  nano: [1_500, 9_000],
  micro: [8_000, 40_000],
  macro: [40_000, 150_000],
  mega: [150_000, 450_000],
  celebrity: [500_000, 1_500_000],
};

function expand<T extends string>(plan: Array<[T, number]>): T[] {
  const out: T[] = [];
  for (const [value, n] of plan) for (let i = 0; i < n; i++) out.push(value);
  return out;
}

function kycPlan(rng: Rng): KycStatus {
  return rng.weighted<KycStatus>([
    ['verified', 55],
    ['pending', 15],
    ['rejected', 8],
    ['not_started', 14],
    ['skipped', 8],
  ]);
}

function bioFor(category: string, city: string, rng: Rng): string {
  const line = rng.pick([
    'Open to paid and barter collaborations.',
    'Honest reviews, no filler.',
    'Short-form first, long-form on weekends.',
    'Building a community one reel at a time.',
    'Brand-safe, deadline-friendly.',
  ]);
  return `${category.charAt(0).toUpperCase()}${category.slice(1)} creator based in ${city}. ${line}`;
}

function makeDemoCreators(ctx: DemoCtx): DemoCreator[] {
  const rng = makeRng('creators');
  const out: DemoCreator[] = [];
  const phones = new Set<string>();
  const handles = new Set<string>();
  const emails = new Set<string>();
  const cityByName = new Map([...BASE_CITIES, ...EXTRA_CITIES].map((c) => [c.name, c]));
  const nextPhone = (r: Rng): string => {
    for (;;) {
      const p = `+919${r.digits(9)}`;
      if (!phones.has(p)) {
        phones.add(p);
        return p;
      }
    }
  };

  for (const m of ctx.mocks.creators) {
    const r = makeRng(`creator:${m.id}`);
    const bare = m.handle.replace(/^@/, '').toLowerCase();
    handles.add(bare);
    const email = `${bare}@velvet-demo.test`;
    emails.add(email);
    const langs = m.languages.map((l) => LANGUAGE_NAME_TO_CODE[l]).filter((x): x is string => Boolean(x));
    const isSession = m.id === ctx.mocks.sessionCreatorId;
    out.push({
      key: m.id,
      id: uid('creator', m.id),
      userId: uid('user:creator', m.id),
      mock: true,
      name: m.name,
      handle: `@${bare}`,
      handleBare: bare,
      avatarUrl: m.avatar,
      coverUrl: m.cover,
      category: m.category,
      tier: m.tier,
      followers: m.followers,
      engagement: m.engagement,
      avgViews: m.avgViews,
      trustScore: m.trustScore,
      premium: m.premium,
      city: m.city,
      state: m.state,
      cityTier: m.cityTier,
      languages: langs.length ? langs : ['en'],
      yearsExperience: m.yearsExperience,
      ratePaise: BigInt(Math.round(m.rate * 100)),
      igUsername: m.socials.instagram ?? bare,
      ytUsername: m.socials.youtube,
      bio: m.bio ?? bioFor(m.category, m.city, r),
      collabs: m.collabs,
      email,
      phone: nextPhone(r),
      kycStatus: isSession ? 'verified' : kycPlan(r),
      accountStatus: 'active',
      createdAt: addDays(ctx.anchor, -r.int(120, 420)),
      accountIds: { instagram: uid('social_account', `${m.id}:instagram`), youtube: m.socials.youtube ? uid('social_account', `${m.id}:youtube`) : null },
    });
  }

  const categories = rng.shuffle(expand(EXTRA_CREATOR_CATEGORIES));
  const tiers = rng.shuffle(expand(EXTRA_TIER_PLAN)) as CreatorTier[];
  const usedNames = new Set<string>(ctx.mocks.creators.map((c) => c.name));
  const total = categories.length;

  for (let i = 0; i < total; i++) {
    const key = `x_${String(i + 1).padStart(2, '0')}`;
    const r = makeRng(`creator:${key}`);
    const category = categories[i] ?? 'lifestyle';
    const tier = tiers[i] ?? 'micro';
    let name = '';
    let first = '';
    for (;;) {
      first = r.pick(FIRST_NAMES);
      name = `${first} ${r.pick(LAST_NAMES)}`;
      if (!usedNames.has(name)) break;
    }
    usedNames.add(name);
    let bare = '';
    for (let attempt = 0; ; attempt++) {
      const suffix = r.pick(HANDLE_SUFFIX[category] ?? ['creates']);
      bare = `${first.toLowerCase()}${attempt > 2 ? r.digits(2) : ''}.${suffix}`;
      if (!handles.has(bare)) break;
    }
    handles.add(bare);
    const cityName = r.weighted(CITY_WEIGHTS.map(([c, w]) => [c, w] as const));
    const city = cityByName.get(cityName) ?? BASE_CITIES[0]!;
    const [fMin, fMax] = TIER_FOLLOWERS[tier];
    const followers = logUniform(r, fMin, fMax);
    const [eMin, eMax] = TIER_ENGAGEMENT[tier];
    const engagement = Math.round(r.float(eMin, eMax) * 10) / 10;
    const [vMin, vMax] = TIER_VIEW_RATIO[tier];
    const avgViews = Math.round(followers * r.float(vMin, vMax));
    const [rMin, rMax] = TIER_RATE[tier];
    const rateRupees = roundTo(logUniform(r, rMin, rMax), 500);
    const stateLangs = STATE_LANGUAGES[city.state] ?? ['hi', 'en'];
    const languages = [...new Set([stateLangs[0] as string, ...r.sample(stateLangs.slice(1), r.int(0, 2))])];
    const hasScore = i % 17 !== 3;
    const trust = hasScore ? clamp(Math.round(r.normal(77, 12)), 38, 98) : null;
    let accountStatus: DemoCreator['accountStatus'] = 'active';
    let kycStatus = kycPlan(r);
    if (i === 5) accountStatus = 'suspended';
    if (i === 17 || i === 31) {
      accountStatus = 'pending';
      kycStatus = 'not_started';
    }
    const email = `${bare.replace(/\./g, '')}@velvet-demo.test`;
    emails.add(email);
    out.push({
      key,
      id: uid('demo:creator', key),
      userId: uid('demo:user:creator', key),
      mock: false,
      name,
      handle: `@${bare}`,
      handleBare: bare,
      avatarUrl: `https://i.pravatar.cc/300?img=${(i * 7) % 70 + 1}`,
      coverUrl: `https://picsum.photos/seed/${bare}/800/300`,
      category,
      tier,
      followers,
      engagement,
      avgViews,
      trustScore: trust,
      premium: trust !== null && trust >= 85 && followers >= 40_000 && r.chance(0.6),
      city: city.name,
      state: city.state,
      cityTier: city.tier,
      languages,
      yearsExperience: r.int(1, 9),
      ratePaise: BigInt(rateRupees) * 100n,
      igUsername: bare,
      ytUsername: r.chance(0.6) ? bare.replace(/\./g, '') : null,
      bio: bioFor(category, city.name, r),
      collabs: Math.round(clamp(r.normal(followers > 500_000 ? 45 : 14, 9), 0, 90)),
      email,
      phone: nextPhone(r),
      kycStatus,
      accountStatus,
      createdAt: addDays(ctx.anchor, -r.int(20, 380)),
      accountIds: {
        instagram: uid('demo:social_account', `${key}:instagram`),
        youtube: null,
      },
    });
  }
  for (const c of out) {
    if (!c.mock && c.ytUsername) c.accountIds.youtube = uid('demo:social_account', `${c.key}:youtube`);
  }
  return out;
}

async function seedStaff(ctx: DemoCtx): Promise<void> {
  const { db, crypto, passwordHash } = ctx;
  for (const role of ADMIN_ROLES) {
    const meta = STAFF_TITLES[role] ?? { name: `Demo ${role}`, title: role, department: 'Operations' };
    const email = `staff.${role}@velvet-demo.test`;
    const userId = uid('demo:user:admin', email);
    const user = await db.user.upsert({
      where: { email },
      create: {
        id: userId,
        kind: 'admin',
        status: 'active',
        name: meta.name,
        email,
        emailHash: crypto.blindIndexEmail(email),
        emailVerifiedAt: ctx.anchor,
        passwordHash,
        passwordChangedAt: ctx.anchor,
        lastActiveAt: addDays(ctx.anchor, -1),
      },
      update: { name: meta.name, status: 'active', passwordHash, emailHash: crypto.blindIndexEmail(email) },
    });
    await db.staffProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, title: meta.title, department: meta.department, mfaRequired: true },
      update: { title: meta.title, department: meta.department, disabledAt: null },
    });
    const roleRow = await db.role.findUniqueOrThrow({ where: { scope_key: { scope: 'admin', key: role } } });
    await db.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: roleRow.id } },
      create: { userId: user.id, roleId: roleRow.id },
      update: {},
    });
    ctx.staff[role] = { role, userId: user.id, email, name: meta.name } satisfies DemoStaff;
  }
  ctx.log('staff', ADMIN_ROLES.length);

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@velvetpitch.com').trim().toLowerCase();
  const admin = await db.user.findUnique({ where: { email: adminEmail }, select: { id: true } });
  ctx.superAdminUserId = admin?.id ?? null;
  if (admin && !process.env.SEED_ADMIN_PASSWORD?.trim()) {
    await db.user.update({ where: { id: admin.id }, data: { passwordHash, passwordChangedAt: ctx.anchor } });
  }
}

async function seedExtraCities(ctx: DemoCtx): Promise<void> {
  for (const c of EXTRA_CITIES) {
    await ctx.db.city.upsert({
      where: { name_state: { name: c.name, state: c.state } },
      create: { id: uid('city', `${c.name}|${c.state}`), name: c.name, state: c.state, tier: c.tier },
      update: { tier: c.tier, active: true },
    });
  }
  ctx.log('cities', EXTRA_CITIES.length);
}

async function seedCreatorRows(ctx: DemoCtx): Promise<void> {
  const { db, crypto, passwordHash } = ctx;
  let contacts = 0;
  for (const c of ctx.creators) {
    const emailHash = crypto.blindIndexEmail(c.email);
    const phoneHash = crypto.blindIndexPhone(c.phone);
    const userStatus = c.accountStatus === 'suspended' ? 'suspended' : c.accountStatus === 'pending' ? 'pending' : 'active';
    await db.user.upsert({
      where: { id: c.userId },
      create: {
        id: c.userId,
        kind: 'creator',
        status: userStatus,
        name: c.name,
        emailHash,
        phone: c.phone,
        phoneHash,
        emailVerifiedAt: c.createdAt,
        phoneVerifiedAt: c.createdAt,
        passwordHash,
        passwordChangedAt: c.createdAt,
        avatarUrl: c.avatarUrl,
        createdAt: c.createdAt,
        lastActiveAt: addDays(ctx.anchor, -(c.createdAt.getTime() % 9)),
      },
      update: { name: c.name, status: userStatus, emailHash, phone: c.phone, phoneHash, passwordHash, avatarUrl: c.avatarUrl },
    });

    const data = {
      name: c.name,
      handle: c.handle,
      bio: c.bio,
      avatarUrl: c.avatarUrl,
      coverUrl: c.coverUrl,
      categoryKey: c.category,
      tier: c.tier,
      city: c.city,
      state: c.state,
      cityTier: c.cityTier,
      followers: c.followers,
      engagementRate: c.engagement,
      avgViews: c.avgViews,
      trustScore: c.trustScore,
      trustBand: trustBandFor(c.trustScore),
      premium: c.premium,
      yearsExperience: c.yearsExperience,
      ratePaise: c.ratePaise,
      kycStatus: c.kycStatus,
      status: c.accountStatus,
      onboardingStage: c.accountStatus === 'pending' ? ('profile' as const) : ('complete' as const),
      collabs: c.collabs,
    };
    await db.creator.upsert({
      where: { id: c.id },
      create: { id: c.id, userId: c.userId, createdAt: c.createdAt, ...data },
      update: data,
    });

    const existing = await db.creatorContact.findUnique({ where: { creatorId: c.id }, select: { emailHash: true, phoneHash: true } });
    if (!existing || existing.emailHash !== emailHash || existing.phoneHash !== phoneHash) {
      const enc = {
        emailEnc: await crypto.encrypt(c.email),
        phoneEnc: await crypto.encrypt(c.phone),
        whatsappEnc: await crypto.encrypt(c.phone),
        emailHash,
        phoneHash,
        whatsappHash: phoneHash,
        emailMasked: maskEmail(c.email),
        phoneMasked: maskPhone(c.phone),
      };
      await db.creatorContact.upsert({ where: { creatorId: c.id }, create: { creatorId: c.id, ...enc }, update: enc });
      contacts++;
    }

    await db.creatorLanguage.createMany({
      data: c.languages.map((languageCode) => ({ creatorId: c.id, languageCode })),
      skipDuplicates: true,
    });
  }
  ctx.log('creators', ctx.creators.length);
  ctx.log('creator_contacts', contacts);
}

async function seedPortfolio(ctx: DemoCtx): Promise<void> {
  const brandNames = ctx.mocks.brands.map((b) => b.name);
  const types = ['reel', 'post', 'video', 'story', 'mixed'] as const;
  let n = 0;
  for (const c of ctx.creators) {
    if (c.mock) continue;
    const r = makeRng(`portfolio:${c.key}`);
    const count = r.int(2, 5);
    for (let i = 0; i < count; i++) {
      const id = uid('demo:portfolio_item', `${c.key}:${i}`);
      const brand = r.chance(0.7) ? r.pick(brandNames) : r.pick(['Local Studio', 'Indie Label', 'Chai Collective', 'Urban Roots']);
      const views = Math.round(c.avgViews * r.float(0.6, 2.4));
      const data = {
        brandName: brand,
        title: `${brand} ${r.pick(['launch reel', 'unboxing', 'try-on', 'review', 'day in the life', 'giveaway'])}`,
        type: r.weighted([[types[0], 55], [types[1], 20], [types[2], 15], [types[3], 5], [types[4], 5]] as const),
        coverUrl: `https://picsum.photos/seed/${c.handleBare}-${i}/600/600`,
        link: `https://instagram.com/reel/${r.hex(11)}`,
        views,
        likes: Math.round(views * r.float(0.04, 0.12)),
        position: i,
      };
      await ctx.db.portfolioItem.upsert({ where: { id }, create: { id, creatorId: c.id, ...data }, update: data });
      n++;
    }
  }
  ctx.log('portfolio_items', n);
}

function buildBrands(ctx: DemoCtx): DemoBrand[] {
  const cityState = new Map([...BASE_CITIES, ...EXTRA_CITIES].map((c) => [c.name, c.state]));
  const roles: BrandRole[] = ['owner', 'campaign_manager', 'analyst', 'finance'];
  const used = new Set<string>();
  const out: DemoBrand[] = [];
  let nameCursor = 0;
  for (const b of ctx.mocks.brands) {
    const brandSlug = slug(b.name);
    const id = uid('brand', b.id);
    const state = cityState.get(b.city) ?? 'Maharashtra';
    const isSession = b.id === ctx.mocks.sessionBrandId;
    const members: DemoMember[] = [];
    if (isSession && ctx.mocks.team.length >= 4) {
      for (const m of ctx.mocks.team) {
        const email = m.email.trim().toLowerCase();
        const role = m.role.trim().toLowerCase().replace(/\s+/g, '_') as BrandRole;
        if (!(BRAND_ROLES as readonly string[]).includes(role)) continue;
        used.add(email);
        members.push({ userId: uid('user:brand', email), name: m.name, email, role });
      }
    }
    if (members.length < 4) {
      for (const role of roles) {
        if (members.some((m) => m.role === role)) continue;
        const [first, last] = BRAND_MEMBER_NAMES[nameCursor % BRAND_MEMBER_NAMES.length] as [string, string];
        nameCursor++;
        let email = `${first.toLowerCase()}.${last.toLowerCase()}@${brandSlug}.test`;
        if (used.has(email)) email = `${first.toLowerCase()}.${last.toLowerCase()}.${role}@${brandSlug}.test`;
        used.add(email);
        members.push({ userId: uid('user:brand', email), name: `${first} ${last}`, email, role });
      }
    }
    const owner = members.find((m) => m.role === 'owner') ?? (members[0] as DemoMember);
    out.push({
      key: b.id,
      id,
      name: b.name,
      legalName: `${b.name} Private Limited`,
      category: b.category,
      city: b.city,
      state,
      stateCode: b.gst.slice(0, 2).toUpperCase() || STATE_CODES[state] || '27',
      gstin: b.gst.toUpperCase(),
      verified: b.verified,
      owner,
      members,
    });
  }
  return out;
}

async function seedBrandRows(ctx: DemoCtx): Promise<void> {
  const { db, crypto, passwordHash } = ctx;
  let members = 0;
  let invites = 0;
  const mockById = new Map(ctx.mocks.brands.map((b) => [b.id, b]));
  for (const [idx, b] of ctx.brands.entries()) {
    const r = makeRng(`brand:${b.key}`);
    const brandSlug = slug(b.name);
    const mock = mockById.get(b.key);
    const data = {
      name: b.name,
      legalName: b.legalName,
      categoryKey: b.category,
      city: b.city,
      state: b.state,
      stateCode: b.stateCode,
      website: `https://www.${brandSlug}.test`,
      about: BRAND_ABOUT[b.category] ?? 'Consumer brand working with Indian creators.',
      handles: [brandSlug],
      verified: b.verified,
      verifiedAt: b.verified ? addDays(ctx.anchor, -r.int(30, 200)) : null,
      verifiedById: b.verified ? (ctx.staff['brand_onboarding']?.userId ?? null) : null,
      rating: mock?.rating ?? null,
      status: 'active' as const,
      billingEmail: `billing@${brandSlug}.test`,
      billingAddress: json({ line1: `${r.int(12, 480)}, ${r.pick(STREETS)}`, city: b.city, state: b.state, pincode: `${r.int(110, 800)}${r.digits(3)}`, country: 'IN' }),
    };
    await db.brand.upsert({
      where: { id: b.id },
      create: { id: b.id, gstin: b.gstin, logoUrl: mock?.logo ?? null, coverUrl: mock?.cover ?? null, ...data },
      update: data,
    });

    for (const m of b.members) {
      const lastActiveAt = addDays(ctx.anchor, -r.int(0, 6));
      const memberPhone = `+917${(createHash('sha256').update(`brand-member-phone:${m.email}`).digest().readUInt32BE(0) % 1_000_000_000).toString().padStart(9, '0')}`;
      const memberPhoneHash = crypto.blindIndexPhone(memberPhone);
      await db.user.upsert({
        where: { email: m.email },
        create: {
          id: m.userId,
          kind: 'brand_member',
          status: 'active',
          name: m.name,
          email: m.email,
          emailHash: crypto.blindIndexEmail(m.email),
          emailVerifiedAt: ctx.anchor,
          phone: memberPhone,
          phoneHash: memberPhoneHash,
          phoneVerifiedAt: ctx.anchor,
          passwordHash,
          passwordChangedAt: ctx.anchor,
          lastActiveAt,
        },
        update: { name: m.name, passwordHash, lastActiveAt, phone: memberPhone, phoneHash: memberPhoneHash },
      });
      const user = await db.user.findUniqueOrThrow({ where: { email: m.email }, select: { id: true } });
      m.userId = user.id;
      await db.brandMember.upsert({
        where: { brandId_userId: { brandId: b.id, userId: user.id } },
        create: { id: uid('brand_member', `${b.id}:${m.email}`), brandId: b.id, userId: user.id, role: m.role, invitedById: m.role === 'owner' ? null : b.owner.userId, lastActiveAt },
        update: { role: m.role, lastActiveAt, removedAt: null },
      });
      members++;
    }
    const owner = b.members.find((m) => m.role === 'owner');
    if (owner) b.owner = owner;

    await db.brandSetting.upsert({
      where: { brandId: b.id },
      create: { brandId: b.id, data: json({ twoStepApprovals: idx % 3 === 0, weeklyDigest: true, applicantAlerts: idx % 2 === 0, currency: 'INR' }) },
      update: { data: json({ twoStepApprovals: idx % 3 === 0, weeklyDigest: true, applicantAlerts: idx % 2 === 0, currency: 'INR' }) },
    });

    const inviteStates: Array<{ role: BrandRole; status: 'pending' | 'expired' | 'revoked' | 'accepted'; sentDaysAgo: number }> = [];
    if (idx % 2 === 0) inviteStates.push({ role: 'campaign_manager', status: 'pending', sentDaysAgo: 2 });
    if (idx % 3 === 0) inviteStates.push({ role: 'analyst', status: 'expired', sentDaysAgo: 21 });
    if (idx % 4 === 1) inviteStates.push({ role: 'finance', status: 'revoked', sentDaysAgo: 9 });
    if (idx % 4 === 2) inviteStates.push({ role: 'analyst', status: 'accepted', sentDaysAgo: 14 });
    for (const [i, inv] of inviteStates.entries()) {
      const email = `invitee${i + 1}@${brandSlug}.test`;
      const id = uid('demo:brand_invite', `${b.id}:${email}`);
      const sentAt = addDays(ctx.anchor, -inv.sentDaysAgo);
      const data2 = {
        brandId: b.id,
        email,
        role: inv.role,
        tokenHash: createHash('sha256').update(`demo-invite:${id}`).digest('hex'),
        status: inv.status,
        invitedById: b.owner.userId,
        sentAt,
        expiresAt: addDays(sentAt, 7),
        acceptedAt: inv.status === 'accepted' ? addDays(sentAt, 1) : null,
        acceptedUserId: inv.status === 'accepted' ? (b.members.find((m) => m.role === inv.role)?.userId ?? null) : null,
        resendCount: inv.status === 'expired' ? 2 : 0,
      };
      await db.brandInvite.upsert({ where: { id }, create: { id, ...data2 }, update: data2 });
      invites++;
    }
  }
  ctx.log('brands', ctx.brands.length);
  ctx.log('brand_members', members);
  ctx.log('brand_invites', invites);
}

export async function seedPeople(ctx: DemoCtx): Promise<void> {
  await seedStaff(ctx);
  await seedExtraCities(ctx);
  ctx.creators = makeDemoCreators(ctx);
  await seedCreatorRows(ctx);
  await seedPortfolio(ctx);
  ctx.brands = buildBrands(ctx);
  await seedBrandRows(ctx);
}
