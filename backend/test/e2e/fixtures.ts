import { randomUUID } from 'node:crypto';
import { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { SessionService } from '../../src/modules/core/auth/session.service.js';
import type { Harness } from './harness.js';

export const CANARY = {
  email: 'canary+leak@velvet-canary.test',
  whatsapp: '+919000000017',
  digits: '9000000017',
  handle: '@canary.creator',
} as const;

export interface World {
  brandA: { id: string; ownerId: string; token: string; campaignId: string };
  brandB: { id: string; ownerId: string; token: string; campaignId: string };
  creatorA: { id: string; userId: string; token: string; applicationToA: string };
  creatorB: { id: string; userId: string; token: string; applicationToB: string };
}

async function ensureCategory(prisma: PrismaService) {
  await prisma.category.upsert({ where: { key: 'lifestyle' }, create: { key: 'lifestyle', label: 'Lifestyle', emoji: '*' }, update: {} });
}

async function brand(prisma: PrismaService, crypto: CryptoService, sessions: SessionService, label: string) {
  const email = `owner-${label}-${randomUUID().slice(0, 8)}@brand.test`;
  const user = await prisma.user.create({
    data: { kind: 'brand_member', name: `Owner ${label}`, email, emailHash: crypto.blindIndexEmail(email) },
  });
  const b = await prisma.brand.create({
    data: { name: `Brand ${label}`, isTest: true, categoryKey: 'lifestyle', status: 'active', verified: true, members: { create: { userId: user.id, role: 'owner' } } },
  });
  const campaign = await prisma.campaign.create({
    data: {
      brandId: b.id,
      isTest: true,
      title: `Campaign ${label}`,
      type: 'paid',
      contentType: 'reel',
      budgetPaise: 2_500_000n,
      slots: 5,
      deadline: new Date(Date.now() + 30 * 86_400_000),
      guidelines: 'Be authentic.',
      status: 'live',
      publishedAt: new Date(),
      creditCost: 25,
    },
  });
  const tokens = await sessions.issue(user.id, ['pwd'], { clientType: 'mobile' });
  return { id: b.id, ownerId: user.id, token: tokens.accessToken, campaignId: campaign.id };
}

async function creator(prisma: PrismaService, sessions: SessionService, label: string, contact: { email: string; whatsapp: string; handle: string }) {
  const user = await prisma.user.create({ data: { kind: 'creator', name: `Creator ${label}` } });
  const c = await prisma.creator.create({
    data: {
      userId: user.id,
      isTest: true,
      name: `Creator ${label}`,
      handle: `${contact.handle}.${randomUUID().slice(0, 6)}`,
      categoryKey: 'lifestyle',
      tier: 'micro',
      followers: 50_000,
      engagementRate: 5.5,
      avgViews: 20_000,
      trustScore: 90,
      trustBand: 'excellent',
      onboardingStage: 'complete',
      bio: 'Lifestyle creator',
    },
  });
  await prisma.creatorContact.upsertPlain(c.id, { email: contact.email, whatsapp: contact.whatsapp, phone: contact.whatsapp });
  const tokens = await sessions.issue(user.id, ['otp'], { clientType: 'mobile' });
  return { id: c.id, userId: user.id, token: tokens.accessToken };
}

export async function buildWorld(h: Harness): Promise<World> {
  const prisma = h.get(PrismaService);
  const crypto = h.get(CryptoService);
  const sessions = h.get(SessionService);
  await ensureCategory(prisma);
  const brandA = await brand(prisma, crypto, sessions, 'A');
  const brandB = await brand(prisma, crypto, sessions, 'B');
  const cA = await creator(prisma, sessions, 'A', { email: CANARY.email, whatsapp: CANARY.whatsapp, handle: CANARY.handle });
  const cB = await creator(prisma, sessions, 'B', { email: 'other@creator.test', whatsapp: '+919811111111', handle: '@other.creator' });
  const appA = await prisma.application.create({
    data: { campaignId: brandA.campaignId, creatorId: cA.id, status: 'shortlisted', creditCost: 25, note: 'Excited to collaborate' },
  });
  const appB = await prisma.application.create({
    data: { campaignId: brandB.campaignId, creatorId: cB.id, status: 'applied', creditCost: 25 },
  });
  await prisma.portfolioItem.create({ data: { creatorId: cA.id, brandName: 'Brand A', title: 'Reel', type: 'reel', link: 'https://instagram.com/p/canary' } });
  return {
    brandA,
    brandB,
    creatorA: { ...cA, applicationToA: appA.id },
    creatorB: { ...cB, applicationToB: appB.id },
  };
}

export function auth(token: string) {
  return { authorization: `Bearer ${token}` };
}
