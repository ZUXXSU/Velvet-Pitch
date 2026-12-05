import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { FALLBACK_ER, FALLBACK_LPC, scoreAudience } from '../../src/modules/trustsafety/audience-quality.score.js';
import { uuidV5, SEED_ROOT_NAMESPACE } from './demo.lib.js';

const DAY = 86_400_000;
const id = (k: string) => uuidV5(SEED_ROOT_NAMESPACE, `trustsafety:${k}`);

export async function seedTrustSafety(db: PrismaClient, log: (section: string, n: number) => void = () => undefined): Promise<void> {
  const creators = await db.creator.findMany({ where: { deletedAt: null }, select: { id: true, tier: true, followers: true, engagementRate: true }, orderBy: { followers: 'desc' } });
  const benches = await db.tierBenchmark.findMany({ where: { platform: 'instagram', metric: { in: ['er_followers', 'likes_per_comment'] } } });
  const bench = (tier: string, metric: string) => benches.find((b) => b.tier === tier && b.metric === metric);
  let scored = 0;
  for (const [i, c] of creators.entries()) {
    const [daily, snap] = await Promise.all([
      db.followerDaily.findMany({ where: { creatorId: c.id, date: { gte: new Date(Date.now() - 90 * DAY) } }, select: { date: true, followers: true }, orderBy: { date: 'asc' } }),
      db.profileSnapshot.findFirst({ where: { creatorId: c.id }, orderBy: { capturedAt: 'desc' }, select: { avgLikes: true, avgComments: true } }),
    ]);
    const er = bench(c.tier, 'er_followers');
    const lpc = bench(c.tier, 'likes_per_comment');
    let r = scoreAudience({
      tier: c.tier,
      followers: c.followers,
      engagementRatePct: c.engagementRate,
      daily,
      avgLikes: snap?.avgLikes ?? null,
      avgComments: snap?.avgComments ?? null,
      posts: [],
      erBenchmark: er ? { median: er.median, p10: er.p10, p90: er.p90 } : (FALLBACK_ER[c.tier] ?? FALLBACK_ER.micro!),
      likesPerCommentBenchmark: lpc ? { median: lpc.median, p10: lpc.p10, p90: lpc.p90 } : FALLBACK_LPC,
    });
    if (i === 1 || i === 4) {
      r = {
        score: i === 1 ? 38 : 46,
        band: 'low',
        flags: [
          { key: 'growth_spike', label: '', severity: 'high' },
          { key: 'low_comment_ratio', label: '', severity: 'high' },
          ...(i === 1 ? [{ key: 'suspicious_post_metrics' as const, label: '', severity: 'medium' as const }] : []),
        ],
        signals: { ...r.signals, maxDailyGainPct: i === 1 ? 21.4 : 12.8, growthZ: i === 1 ? 9.6 : 6.1, likesPerComment: i === 1 ? 410 : 260 },
      };
    }
    const data = {
      score: r.score,
      band: r.band,
      flags: r.flags.map((f) => f.key),
      signals: { ...r.signals, severities: Object.fromEntries(r.flags.map((f) => [f.key, f.severity])) },
      reviewStatus: r.band === 'low' ? 'pending' : 'none',
      computedAt: new Date(),
    };
    await db.audienceQuality.upsert({ where: { creatorId: c.id }, create: { creatorId: c.id, ...data }, update: data });
    scored++;
  }
  log('audience_quality', scored);

  const apps = await db.application.findMany({
    where: { OR: [{ boardCard: { hiredAt: { not: null } } }, { status: { in: ['content_submitted', 'live'] } }], campaign: { deletedAt: null, type: { not: 'barter' } } },
    orderBy: { appliedAt: 'asc' },
    take: 4,
    select: { id: true, creatorId: true, creator: { select: { ratePaise: true } }, campaign: { select: { id: true, brandId: true, budgetPaise: true, slots: true } }, payout: { select: { id: true } } },
  });
  const plans = ['funded', 'disputed', 'released', 'awaiting_funding'] as const;
  let holds = 0;
  for (const [i, app] of apps.entries()) {
    const plan = plans[i]!;
    const hid = id(`escrow:${app.id}`);
    const amount = app.creator.ratePaise ?? (app.campaign.budgetPaise && app.campaign.slots > 0 ? app.campaign.budgetPaise / BigInt(app.campaign.slots) : 1_500_000n);
    const fundedAt = new Date(Date.now() - (6 - i) * DAY);
    let orderId: string | null = null;
    if (plan !== 'awaiting_funding') {
      const oid = id(`order:${app.id}`);
      await db.paymentOrder.upsert({
        where: { id: oid },
        create: { id: oid, brandId: app.campaign.brandId, provider: 'cashfree', kind: 'escrow', providerOrderId: `seed_escrow_${app.id.slice(-12)}`, providerPaymentId: `seed_pay_${app.id.slice(-12)}`, amountPaise: amount, status: 'paid', mode: 'test', method: 'upi', signatureVerified: true, receipt: `ESCROW-${hid.slice(-8).toUpperCase()}`, idempotencyKey: `seed_escrow_${app.id}`, paidAt: fundedAt, notes: { escrowId: hid } },
        update: {},
      });
      orderId = oid;
    }
    const status = plan;
    const base = {
      campaignId: app.campaign.id,
      brandId: app.campaign.brandId,
      creatorId: app.creatorId,
      amountPaise: amount,
      releasedPaise: plan === 'released' ? amount : 0n,
      status,
      paymentOrderId: orderId,
      payoutId: plan === 'released' ? (app.payout?.id ?? null) : null,
      fundedAt: plan === 'awaiting_funding' ? null : fundedAt,
      approvedAt: plan === 'released' ? new Date(fundedAt.getTime() + 2 * DAY) : null,
      autoReleaseAt: plan === 'funded' ? new Date(Date.now() + 5 * DAY) : null,
      releasedAt: plan === 'released' ? new Date(fundedAt.getTime() + 2 * DAY) : null,
    };
    await db.escrowHold.upsert({ where: { applicationId: app.id }, create: { id: hid, applicationId: app.id, idempotencyKey: `seed:${app.id}`, ...base }, update: base });
    const realId = (await db.escrowHold.findUniqueOrThrow({ where: { applicationId: app.id }, select: { id: true } })).id;
    const evs: { kind: string; actorType: string; at: number; amount?: bigint; note?: string }[] = [{ kind: 'created', actorType: 'brand', at: -1, amount }];
    if (plan !== 'awaiting_funding') evs.push({ kind: 'funded', actorType: 'system', at: 0, amount });
    if (plan === 'funded') evs.push({ kind: 'auto_release_scheduled', actorType: 'system', at: 1, note: base.autoReleaseAt!.toISOString().slice(0, 10) });
    if (plan === 'disputed') evs.push({ kind: 'disputed', actorType: 'brand', at: 1, note: 'Deliverable not as briefed' });
    if (plan === 'released') evs.push({ kind: 'content_approved', actorType: 'brand', at: 2 }, { kind: 'released', actorType: 'system', at: 2, amount, note: 'Released on content approval' });
    for (const [k, e] of evs.entries()) {
      const eid = id(`event:${app.id}:${k}`);
      await db.escrowEvent.upsert({ where: { id: eid }, create: { id: eid, escrowId: realId, kind: e.kind, actorType: e.actorType, amountPaise: e.amount ?? null, note: e.note ?? null, createdAt: new Date(fundedAt.getTime() + e.at * DAY + k * 60_000) }, update: {} });
    }
    if (plan === 'disputed') {
      const did = id(`dispute:${app.id}`);
      await db.escrowDispute.upsert({ where: { id: did }, create: { id: did, escrowId: realId, raisedBy: 'brand', reason: 'Deliverable not as briefed', details: 'The reel skipped the product close-up we asked for in the brief.' }, update: {} });
    }
    holds++;
  }
  log('escrow_holds', holds);

  const brands = await db.brand.findMany({ where: { deletedAt: null }, select: { id: true, name: true, legalName: true, verified: true, gstin: true }, orderBy: { createdAt: 'asc' }, take: 20 });
  const unverified = brands.find((b) => !b.verified);
  const verified = brands.find((b) => b.verified);
  let reqs = 0;
  if (unverified) {
    const rid = id(`verify:${unverified.id}`);
    await db.brandVerificationRequest.upsert({
      where: { id: rid },
      create: { id: rid, brandId: unverified.id, gstin: '27AAPFU0939F1ZV', cin: 'U74999MH2020PTC123456', legalName: unverified.legalName ?? unverified.name, documents: [{ type: 'gst_certificate', key: 'brand_document/seed/gst-certificate.pdf', name: 'GST certificate.pdf' }], checks: { gstinFormat: true, gstinChecksum: true, stateCode: '27', cinFormat: true, gstCertificate: true, providerActive: null, nameMatch: null }, providerResult: { attempted: true, error: 'Verification provider unavailable' }, status: 'pending', reason: 'Verification provider unavailable' },
      update: {},
    });
    reqs++;
  }
  if (verified) {
    const rid = id(`verify:${verified.id}`);
    await db.brandVerificationRequest.upsert({
      where: { id: rid },
      create: { id: rid, brandId: verified.id, gstin: verified.gstin ?? '29AAGCB7383J1Z4', legalName: verified.legalName ?? verified.name, documents: [{ type: 'gst_certificate', key: 'brand_document/seed/gst.pdf', name: 'GST certificate.pdf' }], checks: { gstinFormat: true, gstinChecksum: true, stateCode: (verified.gstin ?? '29').slice(0, 2), cinFormat: null, gstCertificate: true, providerActive: true, nameMatch: true }, providerResult: { attempted: true, provider: 'cashfree', mode: 'test', valid: true, active: true, nameScore: 1 }, status: 'auto_approved', decidedAt: new Date() },
      update: {},
    });
    reqs++;
  }
  log('brand_verification_requests', reqs);
}
