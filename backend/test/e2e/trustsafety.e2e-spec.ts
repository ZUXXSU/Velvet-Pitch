import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { EscrowService } from '../../src/modules/trustsafety/escrow.service.js';
import { checkGstin } from '../../src/modules/trustsafety/brand-verification.service.js';
import { scoreAudience, FALLBACK_ER, FALLBACK_LPC } from '../../src/modules/trustsafety/audience-quality.score.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, type World } from './fixtures.js';

describe('trustsafety: audience quality, escrow, brand verification', () => {
  let h: Harness;
  let w: World;
  let prisma: PrismaService;

  beforeAll(async () => {
    h = await startHarness();
    w = await buildWorld(h);
    prisma = h.get(PrismaService);
  });

  afterAll(async () => {
    await h?.stop();
  });

  const call = (method: 'GET' | 'POST', url: string, token: string, payload?: unknown) =>
    h.inject({ method, url, headers: auth(token), ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}) });

  it('scores spikes and low comment ratio below clean profiles', () => {
    const day = (n: number, f: number) => ({ date: new Date(Date.UTC(2026, 0, n)), followers: f });
    const clean = scoreAudience({ tier: 'micro', followers: 50_000, engagementRatePct: 3.5, daily: Array.from({ length: 30 }, (_, i) => day(i + 1, 50_000 + i * 50)), avgLikes: 1500, avgComments: 40, posts: [], erBenchmark: FALLBACK_ER.micro!, likesPerCommentBenchmark: FALLBACK_LPC });
    const spiky = scoreAudience({ tier: 'micro', followers: 80_000, engagementRatePct: 0.8, daily: Array.from({ length: 30 }, (_, i) => day(i + 1, i === 20 ? 70_000 : i > 20 ? 80_000 : 50_000 + i * 20)), avgLikes: 4000, avgComments: 5, posts: [{ views: 5_000_000, likes: 10, comments: 0 }], erBenchmark: FALLBACK_ER.micro!, likesPerCommentBenchmark: FALLBACK_LPC });
    expect(clean.score).toBeGreaterThanOrEqual(75);
    expect(spiky.band).toBe('low');
    expect(spiky.flags.map((f) => f.key)).toEqual(expect.arrayContaining(['growth_spike', 'low_engagement', 'low_comment_ratio', 'suspicious_post_metrics']));
  });

  it('brand reads audience quality; creator reads own; admin route guarded', async () => {
    const res = await call('GET', `/v1/brand/creators/${w.creatorA.id}/audience-quality`, w.brandA.token);
    expect(res.statusCode).toBe(200);
    expect(typeof (res.json() as { score: number }).score).toBe('number');
    expect((await call('GET', '/v1/creator/audience-quality', w.creatorA.token)).statusCode).toBe(200);
    expect((await call('GET', `/v1/brand/creators/${w.creatorA.id}/audience-quality`, w.creatorA.token)).statusCode).toBe(403);
    expect((await call('GET', '/v1/admin/trust/audience', w.brandA.token)).statusCode).toBe(403);
  });

  it('validates GSTIN checksum', async () => {
    expect(checkGstin('27AAPFU0939F1ZV').valid).toBe(true);
    expect(checkGstin('27AAPFU0939F1ZX').checksumOk).toBe(false);
    const r = await call('POST', '/v1/brand/trust-verification/check-gstin', w.brandA.token, { gstin: '27AAPFU0939F1ZX' });
    expect((r.json() as { valid: boolean }).valid).toBe(false);
    const bad = await call('POST', '/v1/brand/trust-verification', w.brandA.token, { gstin: '27AAPFU0939F1ZX', documents: [{ type: 'gst_certificate', key: 'x', name: 'x.pdf' }] });
    expect(bad.statusCode).toBe(422);
  });

  it('escrow: dispute blocks release, admin split pays creator via payout and is idempotent', async () => {
    await prisma.boardCard.upsert({ where: { applicationId: w.creatorA.applicationToA }, create: { applicationId: w.creatorA.applicationToA, hiredAt: new Date() }, update: { hiredAt: new Date() } });
    const order = await prisma.paymentOrder.create({ data: { brandId: w.brandA.id, provider: 'cashfree', kind: 'escrow', providerOrderId: `t_${randomUUID()}`, amountPaise: 1_000_000n, status: 'paid', mode: 'test', paidAt: new Date(), idempotencyKey: `t_${randomUUID()}` } });
    const hold = await prisma.escrowHold.create({ data: { applicationId: w.creatorA.applicationToA, campaignId: w.brandA.campaignId, brandId: w.brandA.id, creatorId: w.creatorA.id, amountPaise: 1_000_000n, paymentOrderId: order.id, idempotencyKey: `t_${randomUUID()}` } });
    const svc = h.get(EscrowService);
    await svc.sync(hold.id);
    const funded = await call('GET', `/v1/brand/escrow/${hold.id}`, w.brandA.token);
    expect((funded.json() as { status: string }).status).toBe('funded');
    expect((await call('GET', `/v1/brand/escrow/${hold.id}`, w.brandB.token)).statusCode).toBe(404);
    expect((await call('GET', `/v1/creator/escrow/${hold.id}`, w.creatorB.token)).statusCode).toBe(404);
    const prot = await call('GET', `/v1/campaigns/${w.brandA.campaignId}/protection`, w.creatorA.token);
    expect((prot.json() as { protected: boolean }).protected).toBe(true);
    const d = await call('POST', `/v1/creator/escrow/${hold.id}/dispute`, w.creatorA.token, { reason: 'Brand unresponsive' });
    expect((d.json() as { status: string }).status).toBe('disputed');
    expect((await call('POST', `/v1/brand/escrow/${hold.id}/release`, w.brandA.token)).statusCode).toBe(409);
    const res = await svc.resolve(w.brandA.ownerId, hold.id, { resolution: 'release', note: 'Content delivered per brief' });
    expect(res.status).toBe('released');
    expect(res.releasedPaise).toBe(1_000_000);
    const payouts = await prisma.payout.findMany({ where: { applicationId: w.creatorA.applicationToA } });
    expect(payouts).toHaveLength(1);
    expect(payouts[0]!.grossPaise).toBe(1_000_000n);
    await svc.release(hold.id, { type: 'system', id: null }, 'again', `release:${hold.id}`);
    expect(await prisma.payout.count({ where: { applicationId: w.creatorA.applicationToA } })).toBe(1);
    const tl = await call('GET', `/v1/creator/escrow/${hold.id}`, w.creatorA.token);
    expect((tl.json() as { timeline: Array<{ kind: string }> }).timeline.map((t) => t.kind)).toEqual(expect.arrayContaining(['funded', 'disputed', 'dispute_resolved', 'released']));
  });
});
