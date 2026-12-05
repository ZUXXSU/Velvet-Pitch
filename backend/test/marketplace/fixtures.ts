import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { BrandRole, UserKind } from '@velvet/shared';
import { AppModule } from '../../src/app.module.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { TokenService } from '../../src/modules/core/auth/token.service.js';

export const CANARY_EMAIL = `canary+leak-${randomUUID().slice(0, 8)}@velvet-canary.test`;
export const CANARY_PHONE_DIGITS = '9000000000';
export const CANARY_PHONE = `+91${CANARY_PHONE_DIGITS}`;
export const CANARY_WHATSAPP_DIGITS = '9000000001';
export const CANARY_RATE_PAISE = 7_777_777;

export interface Actor {
  userId: string;
  token: string;
  creatorId?: string;
  brandId?: string;
  memberId?: string;
}

export interface World {
  app: NestFastifyApplication;
  prisma: PrismaService;
  creator: Actor;
  otherCreator: Actor;
  brandOwner: Actor;
  brandAnalyst: Actor;
  otherBrandOwner: Actor;
  campaignId: string;
  otherCampaignId: string;
  applicationId: string;
  otherApplicationId: string;
  categoryKey: string;
  languageCode: string;
  close(): Promise<void>;
}

export interface CallResult {
  status: number;
  body: unknown;
  raw: string;
}

export async function call(app: NestFastifyApplication, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, token?: string, payload?: unknown): Promise<CallResult> {
  const res = await app.getHttpAdapter().getInstance().inject({
    method,
    url,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(payload !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(payload !== undefined ? { payload: JSON.stringify(payload) } : {}),
  });
  let body: unknown = null;
  try {
    body = res.body ? JSON.parse(res.body) : null;
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body };
}

async function session(prisma: PrismaService, tokens: TokenService, userId: string, kind: UserKind, extra: { cid?: string; bid?: string; brl?: BrandRole }): Promise<string> {
  const s = await prisma.authSession.create({
    data: { userId, clientType: 'mobile', expiresAt: new Date(Date.now() + 3600_000) },
    select: { id: true },
  });
  return tokens.signAccess({ sub: userId, sid: s.id, knd: kind, ...extra });
}

async function makeCreator(prisma: PrismaService, tokens: TokenService, opts: { categoryKey: string; languageCode: string; email: string; phone: string; whatsapp: string; handle: string }): Promise<Actor> {
  const user = await prisma.user.create({ data: { kind: 'creator', status: 'active', name: `Creator ${opts.handle}` }, select: { id: true } });
  const creator = await prisma.creator.create({
    data: {
      userId: user.id,
      name: `Creator ${opts.handle}`,
      handle: opts.handle,
      categoryKey: opts.categoryKey,
      tier: 'micro',
      city: 'Mumbai',
      state: 'Maharashtra',
      followers: 50_000,
      engagementRate: 4.2,
      avgViews: 12_000,
      trustScore: 82,
      trustBand: 'good',
      ratePaise: BigInt(CANARY_RATE_PAISE),
      status: 'active',
      onboardingStage: 'complete',
      languages: { create: [{ languageCode: opts.languageCode }] },
    },
    select: { id: true },
  });
  await prisma.creatorContact.upsertPlain(creator.id, { email: opts.email, phone: opts.phone, whatsapp: opts.whatsapp });
  await prisma.socialAccount.create({
    data: { creatorId: creator.id, platform: 'instagram', username: opts.handle, connected: true, status: 'active', followers: 50_000 },
  });
  const token = await session(prisma, tokens, user.id, 'creator', { cid: creator.id });
  return { userId: user.id, token, creatorId: creator.id };
}

async function makeBrandMember(prisma: PrismaService, tokens: TokenService, brandId: string, role: BrandRole, email: string): Promise<Actor> {
  const user = await prisma.user.create({ data: { kind: 'brand_member', status: 'active', name: `${role} ${email}`, email }, select: { id: true } });
  const member = await prisma.brandMember.create({ data: { brandId, userId: user.id, role }, select: { id: true } });
  const token = await session(prisma, tokens, user.id, 'brand_member', { bid: brandId, brl: role });
  return { userId: user.id, token, brandId, memberId: member.id };
}

async function makeBrand(prisma: PrismaService, categoryKey: string, name: string): Promise<string> {
  const brand = await prisma.brand.create({
    data: { name, categoryKey, city: 'Bengaluru', state: 'Karnataka', status: 'active', verified: true },
    select: { id: true },
  });
  return brand.id;
}

async function makeLiveCampaign(prisma: PrismaService, brandId: string, title: string): Promise<string> {
  const deadline = new Date(Date.now() + 30 * 86_400_000);
  const campaign = await prisma.campaign.create({
    data: {
      brandId,
      title,
      type: 'paid',
      contentType: 'reel',
      budgetPaise: BigInt(50_000_00),
      slots: 10,
      deadline: new Date(`${deadline.toISOString().slice(0, 10)}T00:00:00.000Z`),
      guidelines: 'Show the product in natural light.',
      status: 'live',
      creditCost: 25,
      publishedAt: new Date(),
      deliverables: { create: [{ label: '1 Reel (30-45s)', contentType: 'reel', position: 0 }] },
    },
    select: { id: true },
  });
  return campaign.id;
}

export async function createWorld(): Promise<World> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix('v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const prisma = app.get(PrismaService);
  const tokens = app.get(TokenService);
  const suffix = randomUUID().slice(0, 8);
  const categoryKey = `test_cat_${suffix}`;
  const languageCode = `t${suffix.slice(0, 4)}`;
  await prisma.category.create({ data: { key: categoryKey, label: 'Test', emoji: 'T' } });
  await prisma.language.create({ data: { code: languageCode, label: 'Test language' } });

  const creator = await makeCreator(prisma, tokens, {
    categoryKey,
    languageCode,
    email: CANARY_EMAIL,
    phone: CANARY_PHONE,
    whatsapp: `+91${CANARY_WHATSAPP_DIGITS}`,
    handle: `canary_${suffix}`,
  });
  const otherCreator = await makeCreator(prisma, tokens, {
    categoryKey,
    languageCode,
    email: `other-${suffix}@velvet-canary.test`,
    phone: '+919000000002',
    whatsapp: '+919000000003',
    handle: `other_${suffix}`,
  });

  const brandId = await makeBrand(prisma, categoryKey, `Brand A ${suffix}`);
  const otherBrandId = await makeBrand(prisma, categoryKey, `Brand B ${suffix}`);
  const brandOwner = await makeBrandMember(prisma, tokens, brandId, 'owner', `owner-a-${suffix}@brand.test`);
  const brandAnalyst = await makeBrandMember(prisma, tokens, brandId, 'analyst', `analyst-a-${suffix}@brand.test`);
  const otherBrandOwner = await makeBrandMember(prisma, tokens, otherBrandId, 'owner', `owner-b-${suffix}@brand.test`);

  const campaignId = await makeLiveCampaign(prisma, brandId, `Campaign A ${suffix}`);
  const otherCampaignId = await makeLiveCampaign(prisma, otherBrandId, `Campaign B ${suffix}`);

  const applied = await call(app, 'POST', `/v1/campaigns/${campaignId}/apply`, creator.token, {
    note: `Love this! WhatsApp me on ${CANARY_PHONE_DIGITS.slice(0, 5)} ${CANARY_PHONE_DIGITS.slice(5)} or ${CANARY_EMAIL}`,
  });
  if (applied.status !== 201) throw new Error(`apply failed: ${applied.status} ${applied.raw}`);
  const applicationId = (applied.body as { application: { id: string } }).application.id;

  const otherApplied = await call(app, 'POST', `/v1/campaigns/${otherCampaignId}/apply`, otherCreator.token, { note: 'Excited to collaborate' });
  if (otherApplied.status !== 201) throw new Error(`apply failed: ${otherApplied.status} ${otherApplied.raw}`);
  const otherApplicationId = (otherApplied.body as { application: { id: string } }).application.id;

  return {
    app,
    prisma,
    creator,
    otherCreator,
    brandOwner,
    brandAnalyst,
    otherBrandOwner,
    campaignId,
    otherCampaignId,
    applicationId,
    otherApplicationId,
    categoryKey,
    languageCode,
    async close() {
      await app.close();
    },
  };
}
