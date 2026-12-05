import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { scanContact } from '@velvet/shared';
import {
  CANARY_EMAIL,
  CANARY_PHONE_DIGITS,
  CANARY_RATE_PAISE,
  CANARY_WHATSAPP_DIGITS,
  call,
  createWorld,
  type World,
} from './fixtures.js';

const CREATOR_PUBLIC_KEYS = new Set([
  'id',
  'name',
  'handle',
  'avatarUrl',
  'coverUrl',
  'category',
  'tier',
  'city',
  'state',
  'languages',
  'followers',
  'engagementRate',
  'avgViews',
  'trustScore',
  'trustBand',
  'premium',
  'yearsExperience',
  'portfolio',
]);

const FORBIDDEN_KEY = /^(email|phone|mobile|whatsapp|contact|aadhaar|pan|accountNumber|ratePaise|socials|bio|kycStatus|flags|strikes|isMinor)$/i;

function assertNoCanary(label: string, raw: string): void {
  expect(raw, `${label} leaked canary email`).not.toContain(CANARY_EMAIL);
  expect(raw, `${label} leaked canary email (case)`).not.toContain(CANARY_EMAIL.toLowerCase());
  expect(raw, `${label} leaked canary phone`).not.toContain(CANARY_PHONE_DIGITS);
  expect(raw, `${label} leaked canary whatsapp`).not.toContain(CANARY_WHATSAPP_DIGITS);
  expect(raw, `${label} leaked creator rate`).not.toContain(String(CANARY_RATE_PAISE));
}

function walkCreators(label: string, value: unknown): void {
  if (Array.isArray(value)) {
    for (const v of value) walkCreators(label, v);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'creator' && v && typeof v === 'object') {
      for (const k of Object.keys(v as Record<string, unknown>)) {
        expect(CREATOR_PUBLIC_KEYS.has(k), `${label}: creator.${k} is not whitelisted`).toBe(true);
      }
    }
    walkCreators(label, v);
  }
}

function walkKeys(label: string, value: unknown, path: string[] = []): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkKeys(label, v, [...path, String(i)]));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const inTeam = path.includes('members') || path.includes('invites');
    const isChannelToggle = path.includes('notifications') && typeof v === 'boolean';
    if (!inTeam && !isChannelToggle && key !== 'billingEmail') {
      expect(FORBIDDEN_KEY.test(key), `${label}: forbidden key ${[...path, key].join('.')}`).toBe(false);
    }
    walkKeys(label, v, [...path, key]);
  }
}

describe('contact leak: brand endpoints never expose creator contact', () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
    const shortlist = await call(w.app, 'POST', `/v1/brand/applications/${w.applicationId}/shortlist`, w.brandOwner.token, {});
    expect(shortlist.status).toBe(200);
    const block = await call(w.app, 'POST', '/v1/brand/blocked-creators', w.brandOwner.token, { creatorId: w.otherCreator.creatorId });
    expect(block.status).toBe(200);
    const submit = await call(w.app, 'POST', `/v1/creator/applications/${w.applicationId}/submissions`, w.creator.token, {
      url: 'https://www.instagram.com/reel/C0aBcDeFgHi/',
      caption: `DM me at ${CANARY_EMAIL} or call ${CANARY_PHONE_DIGITS}`,
    });
    expect([200, 201]).toContain(submit.status);
  }, 120_000);

  afterAll(async () => {
    await w?.close();
  });

  const brandGets = (wd: World): Array<[string, string]> => [
    ['applications list', '/v1/brand/applications'],
    ['applications by campaign', `/v1/brand/applications?campaignId=${wd.campaignId}`],
    ['application detail', `/v1/brand/applications/${wd.applicationId}`],
    ['campaigns list', '/v1/brand/campaigns'],
    ['campaign detail', `/v1/brand/campaigns/${wd.campaignId}`],
    ['campaign posts', `/v1/brand/campaigns/${wd.campaignId}/posts`],
    ['campaign delegation', `/v1/brand/campaigns/${wd.campaignId}/delegation`],
    ['blocked creators', '/v1/brand/blocked-creators'],
    ['team', '/v1/brand/team'],
    ['profile', '/v1/brand/profile'],
    ['settings', '/v1/brand/settings'],
    ['campaign requests', '/v1/brand/campaign-requests'],
  ];

  it('no canary value appears in any brand GET response', async () => {
    for (const [label, url] of brandGets(w)) {
      const res = await call(w.app, 'GET', url, w.brandOwner.token);
      expect(res.status, `${label} ${res.raw}`).toBe(200);
      assertNoCanary(label, res.raw);
      walkCreators(label, res.body);
      walkKeys(label, res.body);
    }
  });

  it('analyst role sees the same brand-safe payloads', async () => {
    for (const [label, url] of brandGets(w).filter(([l]) => l.startsWith('application') || l.startsWith('campaign'))) {
      const res = await call(w.app, 'GET', url, w.brandAnalyst.token);
      if (res.status !== 200) continue;
      assertNoCanary(`analyst ${label}`, res.raw);
      walkCreators(`analyst ${label}`, res.body);
    }
  });

  it('brand decision responses are brand-safe', async () => {
    const res = await call(w.app, 'POST', `/v1/brand/applications/bulk`, w.brandOwner.token, { ids: [w.applicationId], action: 'shortlist' });
    expect(res.status).toBe(200);
    assertNoCanary('bulk', res.raw);
  });

  it('application note is masked before a brand can read it', async () => {
    const res = await call(w.app, 'GET', `/v1/brand/applications/${w.applicationId}`, w.brandOwner.token);
    const note = (res.body as { note?: string | null }).note ?? '';
    expect(note).toContain('[contact removed]');
    expect(scanContact(note).hasContact).toBe(false);
  });

  it('a moderation item and violation were recorded for the leaking creator', async () => {
    const items = await w.prisma.moderationItem.findMany({ where: { userId: w.creator.userId } });
    expect(items.length).toBeGreaterThanOrEqual(1);
    for (const item of items) {
      expect(item.originalEnc).not.toContain(CANARY_EMAIL);
      expect(item.masked).not.toContain(CANARY_EMAIL);
    }
    const violations = await w.prisma.userViolation.count({ where: { userId: w.creator.userId } });
    expect(violations).toBeGreaterThanOrEqual(1);
  });

  it('submission caption is stored masked', async () => {
    const subs = await w.prisma.applicationSubmission.findMany({ where: { applicationId: w.applicationId } });
    expect(subs.length).toBeGreaterThanOrEqual(1);
    for (const s of subs) {
      expect(s.caption ?? '').not.toContain(CANARY_EMAIL);
      expect(s.caption ?? '').not.toContain(CANARY_PHONE_DIGITS);
    }
  });

  it('campaign guidelines with contact details are masked on write', async () => {
    const res = await call(w.app, 'PATCH', `/v1/brand/campaigns/${w.campaignId}`, w.brandOwner.token, {
      guidelines: 'Questions? Ping us at team@outside-agency.example or 98765 43210',
    });
    expect(res.status, res.raw).toBe(200);
    const guidelines = (res.body as { guidelines: string }).guidelines;
    expect(guidelines).not.toContain('outside-agency.example');
    expect(guidelines).not.toContain('98765');
  });

  it('creator still sees own contact on the self profile', async () => {
    const res = await call(w.app, 'GET', '/v1/creator/profile', w.creator.token);
    expect(res.status).toBe(200);
    expect((res.body as { email: string }).email).toBe(CANARY_EMAIL);
  });
});
