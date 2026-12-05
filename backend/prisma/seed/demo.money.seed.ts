import { applyBps, computePayout } from '@velvet/shared';
import { financialYear, fyQuarter, gstSplit } from '../../src/modules/money/domain/money-math.js';
import { STATE_CODES } from './demo.data.js';
import {
  DAY_MS,
  addDays,
  addHours,
  dateOnly,
  json,
  makeRng,
  uid,
  type DemoApplication,
  type DemoBrand,
  type DemoCampaign,
  type DemoCreator,
  type DemoCtx,
  type Rng,
} from './demo.lib.js';

type DocType = 'pan' | 'aadhaar' | 'bank_account' | 'cancelled_cheque' | 'gst';
type DocStatus = 'not_started' | 'pending' | 'verified' | 'rejected' | 'skipped';
type PayoutStatus = 'queued' | 'processing' | 'paid' | 'failed' | 'reversed' | 'on_hold';
type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'void';

interface DocPlan {
  type: DocType;
  status: DocStatus;
  rejectReason?: string;
}

interface PayoutPlan {
  key: string;
  id: string;
  app: DemoApplication;
  status: PayoutStatus;
  grossPaise: bigint;
  commissionBps: number;
  commissionPaise: bigint;
  tdsBps: number;
  tdsPaise: bigint;
  netPaise: bigint;
  panState: 'operative' | 'inoperative';
  paidAt: Date | null;
  expectedAt: Date;
  liveAt: Date | null;
  createdAt: Date;
  holdReason: string | null;
  failureReason: string | null;
  batchKey: 'A' | 'B' | 'C' | null;
}

interface InvoicePlan {
  issuerKey: string;
  number: string;
  kind: 'brand' | 'creator';
  fy: string;
  campaign: DemoCampaign | null;
  brand: DemoBrand | null;
  creator: DemoCreator | null;
  brandName: string;
  issuedAt: Date;
  taxablePaise: bigint;
  gstRateBps: number;
  supplierState: string;
  placeOfSupply: string | null;
  recipientGstin: string | null;
  billTo: string | null;
  sac: string;
  status: InvoiceStatus;
  creditAppliedPaise: bigint;
  amountPaidPaise: bigint;
  paidAt: Date | null;
  lines: Array<{ description: string; quantity: number; unitPaise: bigint }>;
  notes: string | null;
  createdById: string | null;
  supplierGstin: string | null;
  supplier: object;
}

const BANKS: Array<{ code: string; name: string }> = [
  { code: 'HDFC', name: 'HDFC Bank' },
  { code: 'ICIC', name: 'ICICI Bank' },
  { code: 'SBIN', name: 'State Bank of India' },
  { code: 'UTIB', name: 'Axis Bank' },
  { code: 'KKBK', name: 'Kotak Mahindra Bank' },
];

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function letter(r: Rng): string {
  return LETTERS.charAt(r.int(0, LETTERS.length - 1));
}

function docPlan(c: DemoCreator): DocPlan[] {
  switch (c.kycStatus) {
    case 'verified':
      return [
        { type: 'pan', status: 'verified' },
        { type: 'aadhaar', status: 'verified' },
        { type: 'bank_account', status: 'verified' },
        { type: 'cancelled_cheque', status: 'verified' },
        { type: 'gst', status: c.followers > 60_000 ? 'verified' : 'skipped' },
      ];
    case 'pending':
      return [
        { type: 'pan', status: 'pending' },
        { type: 'aadhaar', status: 'pending' },
        { type: 'bank_account', status: 'pending' },
      ];
    case 'rejected':
      return [
        { type: 'pan', status: 'rejected', rejectReason: 'Name on PAN does not match the profile name.' },
        { type: 'aadhaar', status: 'verified' },
        { type: 'bank_account', status: 'pending' },
        { type: 'cancelled_cheque', status: 'rejected', rejectReason: 'Cheque image is unreadable. Please upload a clearer photo.' },
      ];
    case 'skipped':
      return [
        { type: 'pan', status: 'verified' },
        { type: 'aadhaar', status: 'skipped' },
        { type: 'bank_account', status: 'verified' },
        { type: 'cancelled_cheque', status: 'skipped' },
        { type: 'gst', status: 'skipped' },
      ];
    default:
      return c.key.endsWith('1') || c.key.endsWith('5') ? [{ type: 'pan', status: 'not_started' }] : [];
  }
}

async function seedKyc(ctx: DemoCtx): Promise<Map<string, string>> {
  const { db, crypto } = ctx;
  const accounts = new Map<string, string>();
  let docs = 0;
  let verifications = 0;
  let acctCount = 0;
  const reviewer = ctx.staff['creator_approval']?.userId ?? null;
  for (const c of ctx.creators) {
    if (c.accountStatus === 'pending') continue;
    const r = makeRng(`kyc:${c.key}`);
    const plan = docPlan(c);
    const submittedAt = addDays(ctx.anchor, -r.int(8, 90));
    for (const p of plan) {
      const verified = p.status === 'verified';
      const decided = verified || p.status === 'rejected';
      const last4 = p.type === 'pan' ? `${r.digits(3)}${letter(r)}` : p.type === 'gst' ? `${r.digits(1)}Z${r.digits(1)}${letter(r)}` : r.digits(4);
      const data = {
        creatorId: c.id,
        type: p.type,
        status: p.status,
        numberEnc: null,
        numberHash: null,
        last4: p.status === 'not_started' || p.status === 'skipped' ? null : last4,
        nameOnDoc: p.status === 'not_started' || p.status === 'skipped' ? null : c.name,
        fileKey: p.type === 'cancelled_cheque' && p.status !== 'skipped' ? `kyc/demo/${c.key}/cheque.jpg` : null,
        provider: p.status === 'not_started' || p.status === 'skipped' ? null : r.pick(['cashfree', 'signzy', 'idfy'] as const),
        method: p.type === 'aadhaar' ? 'digilocker' : p.type === 'pan' ? 'api' : p.type === 'bank_account' ? 'penny_drop' : p.type === 'gst' ? 'api' : 'upload',
        vendorRef: p.status === 'not_started' || p.status === 'skipped' ? null : `demo_${r.hex(14)}`,
        vendorResult: verified ? json(p.type === 'gst' ? { demo: true, gstin: `${STATE_CODES[c.state] ?? '27'}AAAAA0000A1Z5`, legalName: c.name } : { demo: true, nameMatch: r.int(90, 100) }) : undefined,
        rejectReason: p.rejectReason ?? null,
        submittedAt: p.status === 'not_started' || p.status === 'skipped' ? null : submittedAt,
        verifiedAt: verified ? addDays(submittedAt, r.int(0, 3)) : null,
        reviewedById: decided ? reviewer : null,
        purgeAfter: p.type === 'aadhaar' && verified ? addDays(ctx.anchor, 60) : null,
      };
      await db.kycDocument.upsert({
        where: { creatorId_type: { creatorId: c.id, type: p.type } },
        create: { id: uid('demo:kyc_document', `${c.key}:${p.type}`), ...data },
        update: data,
      });
      docs++;
      if ((p.type === 'pan' || p.type === 'bank_account') && p.status !== 'not_started') {
        const vid = uid('demo:kyc_verification', `${c.key}:${p.type}`);
        const vdata = {
          creatorId: c.id,
          check: p.type === 'pan' ? 'pan' : 'bank_account',
          provider: 'cashfree',
          providerRef: `demo_${r.hex(12)}`,
          status: verified ? 'success' : p.status === 'rejected' ? 'failed' : 'pending',
          score: verified ? r.int(90, 100) : null,
          mode: 'test' as const,
          summary: json({ demo: true }),
        };
        await db.kycVerification.upsert({ where: { id: vid }, create: { id: vid, createdAt: submittedAt, ...vdata }, update: vdata });
        verifications++;
      }
    }
    const pan = plan.find((p) => p.type === 'pan');
    const aadhaar = plan.find((p) => p.type === 'aadhaar');
    const gst = plan.find((p) => p.type === 'gst');
    const kyc = {
      status: c.kycStatus,
      panStatus: pan?.status ?? null,
      aadhaarSeeding: aadhaar?.status === 'verified' ? 'linked' : aadhaar ? 'unknown' : null,
      gstSkipped: gst?.status === 'skipped',
      submittedAt: plan.length ? submittedAt : null,
      decidedAt: c.kycStatus === 'verified' || c.kycStatus === 'rejected' ? addDays(submittedAt, 2) : null,
      decidedById: c.kycStatus === 'verified' || c.kycStatus === 'rejected' ? reviewer : null,
      rejectReason: c.kycStatus === 'rejected' ? 'One or more documents were rejected.' : null,
    };
    await db.creatorKyc.upsert({ where: { creatorId: c.id }, create: { creatorId: c.id, ...kyc }, update: kyc });

    const bank = plan.find((p) => p.type === 'bank_account');
    if (bank && (bank.status === 'verified' || bank.status === 'pending')) {
      const id = uid('demo:payout_account', c.key);
      const number = `999${r.digits(9)}`;
      const b = r.pick(BANKS);
      const acct = {
        creatorId: c.id,
        holderName: c.name,
        accountLast4: number.slice(-4),
        ifsc: `${b.code}0${r.digits(6)}`,
        bankName: b.name,
        verified: bank.status === 'verified',
        verifiedAt: bank.status === 'verified' ? addDays(submittedAt, 1) : null,
        verificationStatus: bank.status === 'verified' ? 'verified' : 'pending',
        registeredName: bank.status === 'verified' ? c.name.toUpperCase() : null,
        nameMatchScore: bank.status === 'verified' ? r.int(92, 100) : null,
        verificationProvider: 'cashfree' as const,
        verificationRef: `demo_${r.hex(12)}`,
        isPrimary: true,
      };
      const existing = await db.payoutAccount.findUnique({ where: { id }, select: { id: true } });
      if (existing) {
        await db.payoutAccount.update({ where: { id }, data: acct });
      } else {
        await db.payoutAccount.create({
          data: { id, ...acct, accountNumberEnc: await crypto.encrypt(number), accountNumberHash: crypto.blindIndex(number) },
        });
      }
      accounts.set(c.key, id);
      acctCount++;
    }
  }
  ctx.log('kyc_documents', docs);
  ctx.log('kyc_verifications', verifications);
  ctx.log('payout_accounts', acctCount);
  return accounts;
}

function roundDown(value: bigint, step: bigint): bigint {
  return (value / step) * step;
}

function buildPayouts(ctx: DemoCtx): PayoutPlan[] {
  const anchor = ctx.anchor;
  const plans: PayoutPlan[] = [];
  const hash = (s: string): number => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  for (const app of ctx.applications) {
    const camp = app.campaign;
    if (camp.type !== 'paid' || !camp.budgetPaise) continue;
    if (app.status !== 'completed' && app.status !== 'live' && app.status !== 'content_submitted') continue;
    const r = makeRng(`payout:${app.key}`);
    const gross = roundDown(camp.budgetPaise / BigInt(Math.max(1, camp.slots)), 1000n);
    if (gross <= 0n) continue;
    const inoperative = hash(app.creator.key) % 15 === 4;
    const tdsBps = gross >= 5_000_000n ? (inoperative ? 2000 : 1000) : 0;
    const split = computePayout(gross, 1000, tdsBps);
    const completedAt = app.completedAt ?? app.postedAt ?? app.appliedAt;
    let status: PayoutStatus;
    if (app.status === 'completed') {
      status = r.weighted<PayoutStatus>([['paid', 62], ['processing', 8], ['queued', 12], ['failed', 6], ['on_hold', 6], ['reversed', 6]]);
    } else {
      status = r.weighted<PayoutStatus>([['queued', 70], ['on_hold', 30]]);
    }
    plans.push({
      key: app.key,
      id: uid('demo:payout', app.key),
      app,
      status,
      grossPaise: gross,
      commissionBps: 1000,
      commissionPaise: split.commissionPaise,
      tdsBps,
      tdsPaise: split.tdsPaise,
      netPaise: split.netPaise,
      panState: inoperative ? 'inoperative' : 'operative',
      paidAt: null,
      expectedAt: dateOnly(addDays(completedAt, 7)),
      liveAt: app.postedAt,
      createdAt: completedAt,
      holdReason: null,
      failureReason: null,
      batchKey: null,
    });
  }
  const required: PayoutStatus[] = ['paid', 'processing', 'queued', 'failed', 'on_hold', 'reversed'];
  const verifiedCompleted = plans.filter((p) => p.app.status === 'completed' && p.app.creator.kycStatus === 'verified');
  let cursor = 0;
  for (const want of required) {
    if (plans.some((p) => p.status === want && (want === 'queued' || want === 'on_hold' || p.app.creator.kycStatus === 'verified'))) continue;
    const target = verifiedCompleted[cursor++];
    if (target) target.status = want;
  }
  for (const p of plans) {
    const r = makeRng(`payout-state:${p.key}`);
    const kycOk = p.app.creator.kycStatus === 'verified';
    if (!kycOk && (p.status === 'paid' || p.status === 'processing' || p.status === 'failed' || p.status === 'reversed')) {
      p.status = 'on_hold';
    }
    const base = p.app.completedAt ?? p.createdAt;
    if (p.status === 'paid' || p.status === 'reversed') {
      const paidAt = addHours(base, 24 * r.float(3, 9));
      if (paidAt.getTime() > anchor.getTime() - 3_600_000) {
        p.status = 'processing';
      } else {
        p.paidAt = paidAt;
      }
    }
    if (p.status === 'failed') p.failureReason = 'Beneficiary bank rejected the transfer. Account is frozen or closed.';
    if (p.status === 'on_hold') p.holdReason = kycOk ? 'Held for brand content approval.' : 'KYC not verified. Payout released after verification.';
  }
  return plans;
}

const BATCH_IDS = { A: uid('demo:payout_batch', 'A'), B: uid('demo:payout_batch', 'B'), C: uid('demo:payout_batch', 'C') };

function assignBatches(plans: PayoutPlan[]): void {
  const paid = plans.filter((p) => p.status === 'paid').sort((a, b) => (a.paidAt?.getTime() ?? 0) - (b.paidAt?.getTime() ?? 0));
  paid.slice(0, 12).forEach((p) => {
    p.batchKey = 'A';
  });
  const rest = plans.filter((p) => p.status === 'failed' || p.status === 'processing' || p.status === 'reversed');
  rest.forEach((p) => {
    p.batchKey = 'B';
  });
  paid.slice(12, 15).forEach((p) => {
    p.batchKey = 'B';
  });
  plans
    .filter((p) => p.status === 'queued')
    .slice(0, 6)
    .forEach((p) => {
      p.batchKey = 'C';
    });
}

async function seedPayouts(ctx: DemoCtx, accounts: Map<string, string>): Promise<PayoutPlan[]> {
  const { db } = ctx;
  const plans = buildPayouts(ctx);
  assignBatches(plans);
  const finance = ctx.staff['finance']?.userId ?? null;
  const approver = ctx.staff['super_admin']?.userId ?? null;
  const sum = (key: 'A' | 'B' | 'C'): { total: bigint; count: number } => {
    const list = plans.filter((p) => p.batchKey === key);
    return { total: list.reduce((s, p) => s + p.netPaise, 0n), count: list.length };
  };
  const batches: Array<{ key: 'A' | 'B' | 'C'; status: 'completed' | 'partially_failed' | 'draft'; source: string; note: string; days: number }> = [
    { key: 'A', status: 'completed', source: 'cycle', note: 'Weekly payout cycle', days: 12 },
    { key: 'B', status: 'partially_failed', source: 'cycle', note: 'Cycle with bank rejections', days: 5 },
    { key: 'C', status: 'draft', source: 'manual', note: 'Draft batch awaiting approval', days: 1 },
  ];
  for (const b of batches) {
    const s = sum(b.key);
    if (s.count === 0) continue;
    const id = BATCH_IDS[b.key];
    const created = addDays(ctx.anchor, -b.days);
    const data = {
      status: b.status,
      source: b.source,
      cycleStart: dateOnly(addDays(created, -7)),
      cycleEnd: dateOnly(created),
      totalPaise: s.total,
      count: s.count,
      provider: 'razorpay' as const,
      createdById: finance,
      approvedById: b.status === 'draft' ? null : approver,
      releasedById: b.status === 'draft' ? null : finance,
      releasedAt: b.status === 'draft' ? null : addHours(created, 4),
      note: b.note,
    };
    await db.payoutBatch.upsert({ where: { id }, create: { id, createdAt: created, ...data }, update: data });
  }
  let tds = 0;
  for (const p of plans) {
    const r = makeRng(`payout-row:${p.key}`);
    const data = {
      kind: 'campaign',
      creatorId: p.app.creator.id,
      applicationId: p.app.id,
      campaignId: p.app.campaign.id,
      campaignTitle: p.app.campaign.title,
      batchId: p.batchKey ? BATCH_IDS[p.batchKey] : null,
      payoutAccountId: accounts.get(p.app.creator.key) ?? null,
      grossPaise: p.grossPaise,
      commissionBps: p.commissionBps,
      commissionPaise: p.commissionPaise,
      tdsSection: p.tdsBps > 0 ? '194J' : null,
      tdsBps: p.tdsBps,
      tdsPaise: p.tdsPaise,
      netPaise: p.netPaise,
      financialYear: financialYear(p.paidAt ?? p.createdAt),
      status: p.status,
      liveAt: p.liveAt,
      expectedAt: p.expectedAt,
      paidAt: p.paidAt,
      utr: p.status === 'paid' ? `UTRDEMO${r.digits(10)}` : null,
      provider: 'razorpay' as const,
      providerPayoutId: p.status === 'queued' || p.status === 'on_hold' ? null : `pout_demo_${r.hex(14)}`,
      mode: 'test' as const,
      attempts: p.status === 'queued' || p.status === 'on_hold' ? 0 : p.status === 'failed' ? 3 : 1,
      failureReason: p.failureReason,
      holdReason: p.holdReason,
    };
    const idempotencyKey = `demo:payout:${p.key}`;
    await db.payout.upsert({
      where: { idempotencyKey },
      create: { id: p.id, idempotencyKey, createdAt: p.createdAt, ...data },
      update: data,
    });
    if (p.tdsPaise > 0n && (p.status === 'paid' || p.status === 'processing')) {
      const at = p.paidAt ?? p.createdAt;
      const deposited = p.status === 'paid' && ctx.anchor.getTime() - at.getTime() > 20 * DAY_MS;
      const tdsData = {
        creatorId: p.app.creator.id,
        panHash: null,
        panState: p.panState,
        financialYear: financialYear(at),
        quarter: fyQuarter(at),
        section: '194J',
        rateBps: p.tdsBps,
        basePaise: p.grossPaise - p.commissionPaise,
        tdsPaise: p.tdsPaise,
        status: deposited ? 'deposited' : 'deducted',
        challanNo: deposited ? `CH${r.digits(8)}` : null,
        depositedAt: deposited ? addDays(at, 14) : null,
      };
      await db.tdsEntry.upsert({ where: { payoutId: p.id }, create: { id: uid('demo:tds_entry', p.key), payoutId: p.id, ...tdsData }, update: tdsData });
      tds++;
    }
  }
  ctx.log('payouts', plans.length);
  ctx.log('payout_batches', batches.filter((b) => sum(b.key).count > 0).length);
  ctx.log('tds_entries', tds);
  return plans;
}

async function bumpSequence(ctx: DemoCtx, key: string, used: number): Promise<void> {
  const existing = await ctx.db.invoiceSequence.findUnique({ where: { key } });
  const next = Math.max(existing?.nextValue ?? 1, used + 1);
  await ctx.db.invoiceSequence.upsert({ where: { key }, create: { key, nextValue: next }, update: { nextValue: next } });
}

function buildBrandInvoices(ctx: DemoCtx): InvoicePlan[] {
  const finance = ctx.staff['finance']?.userId ?? null;
  const supplierGstin = process.env.VELVET_GSTIN?.trim() || null;
  const supplierState = process.env.VELVET_STATE_CODE?.trim() || (supplierGstin ? supplierGstin.slice(0, 2) : '27');
  const supplier = { legalName: process.env.VELVET_LEGAL_NAME?.trim() || 'Velvet Pitch Private Limited', gstin: supplierGstin, stateCode: supplierState, address: process.env.VELVET_ADDRESS?.trim() || 'Mumbai, Maharashtra, India' };
  const pool = ctx.campaigns.filter((c) => c.publishedAt !== null);
  const rows = pool
    .map((c) => {
      const issued = c.status === 'completed' ? addDays(c.closedAt ?? c.deadline, -3) : addDays(c.publishedAt as Date, 2);
      return { c, issued };
    })
    .sort((a, b) => a.issued.getTime() - b.issued.getTime());
  const seq = new Map<string, number>();
  const out: InvoicePlan[] = [];
  for (const [i, { c, issued }] of rows.entries()) {
    const r = makeRng(`brand-invoice:${c.key}`);
    const filled = ctx.applications.filter((a) => a.campaign.key === c.key && (a.status === 'completed' || a.status === 'live' || a.status === 'content_submitted' || a.status === 'shortlisted')).length;
    const creators = Math.max(1, filled || c.slots);
    const lines: InvoicePlan['lines'] = [];
    let taxable: bigint;
    if (c.type === 'paid') {
      taxable = applyBps(c.budgetPaise ?? 0n, 1300);
      lines.push({ description: `Agency fee @ 13% — ${c.title}`, quantity: 1, unitPaise: taxable });
    } else {
      taxable = applyBps((c.productValuePaise ?? 0n) * BigInt(creators), 1000);
      lines.push({ description: `Barter agency fee @ 10% of declared product value — ${c.title}`, quantity: 1, unitPaise: taxable });
    }
    if (taxable <= 0n) continue;
    const fy = financialYear(issued);
    const n = (seq.get(fy) ?? 0) + 1;
    seq.set(fy, n);
    let status: InvoiceStatus;
    if (c.status === 'completed') status = i % 5 === 4 ? 'pending' : 'paid';
    else if (c.status === 'live') status = i % 3 === 0 ? 'paid' : 'pending';
    else if (c.status === 'cancelled') status = 'void';
    else status = 'pending';
    if (i === rows.length - 1 && status === 'pending') status = 'draft';
    const split = gstSplit(taxable, 1800, supplierState, c.brand.stateCode);
    const total = taxable + split.gstPaise;
    const credit = status === 'paid' && i % 7 === 2 ? applyBps(total, 500) : 0n;
    const partial = status === 'pending' && i % 4 === 1 ? applyBps(total, 4000) : 0n;
    const paidAt = status === 'paid' ? addDays(issued, r.int(4, 12)) : null;
    out.push({
      issuerKey: 'velvet',
      number: `${process.env.INVOICE_PREFIX?.trim() || 'VP'}/${fy}/${String(n).padStart(4, '0')}`,
      kind: 'brand',
      fy,
      campaign: c,
      brand: c.brand,
      creator: null,
      brandName: c.brand.legalName,
      issuedAt: dateOnly(issued),
      taxablePaise: taxable,
      gstRateBps: 1800,
      supplierState,
      placeOfSupply: c.brand.stateCode,
      recipientGstin: c.brand.gstin,
      billTo: `${c.brand.city}, ${c.brand.state}`,
      sac: '998361',
      status,
      creditAppliedPaise: credit,
      amountPaidPaise: status === 'paid' ? total - credit : partial,
      paidAt: paidAt && paidAt.getTime() < ctx.anchor.getTime() ? paidAt : status === 'paid' ? addHours(ctx.anchor, -6) : null,
      lines,
      notes: status === 'void' ? 'Voided because the campaign was cancelled.' : null,
      createdById: finance,
      supplierGstin,
      supplier,
    });
  }
  return out;
}

function buildCreatorInvoices(ctx: DemoCtx, payouts: PayoutPlan[]): InvoicePlan[] {
  const out: InvoicePlan[] = [];
  const seq = new Map<string, number>();
  const sorted = [...payouts].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const p of sorted) {
    const c = p.app.creator;
    const camp = p.app.campaign;
    const issued = dateOnly(addDays(p.createdAt, 1));
    const fy = financialYear(issued);
    const issuerKey = `creator:${c.id}`;
    const seqKey = `${issuerKey}:${fy}`;
    const n = (seq.get(seqKey) ?? 0) + 1;
    seq.set(seqKey, n);
    const gstRegistered = c.followers > 60_000 && c.kycStatus === 'verified';
    const supplierState = STATE_CODES[c.state] ?? '27';
    const map: Record<PayoutStatus, InvoiceStatus> = { paid: 'paid', processing: 'pending', queued: 'pending', failed: 'pending', on_hold: 'draft', reversed: 'void' };
    const status = map[p.status];
    const total = p.grossPaise + (gstRegistered ? gstSplit(p.grossPaise, 1800, supplierState, camp.brand.stateCode).gstPaise : 0n);
    out.push({
      issuerKey,
      number: `INV/${fy}/${String(n).padStart(4, '0')}`,
      kind: 'creator',
      fy,
      campaign: camp,
      brand: null,
      creator: c,
      brandName: camp.brand.legalName,
      issuedAt: issued,
      taxablePaise: p.grossPaise,
      gstRateBps: gstRegistered ? 1800 : 0,
      supplierState: gstRegistered ? supplierState : '',
      placeOfSupply: camp.brand.stateCode,
      recipientGstin: camp.brand.gstin,
      billTo: `${camp.brand.city}, ${camp.brand.state}`,
      sac: '998397',
      status,
      creditAppliedPaise: 0n,
      amountPaidPaise: status === 'paid' ? total : 0n,
      paidAt: status === 'paid' ? p.paidAt : null,
      lines: [{ description: `Content creation services — ${camp.title}`, quantity: 1, unitPaise: p.grossPaise }],
      notes: null,
      createdById: c.userId,
      supplierGstin: gstRegistered ? `${supplierState}AAAAA0000A1Z5` : null,
      supplier: { gstin: gstRegistered ? `${supplierState}AAAAA0000A1Z5` : null, stateCode: gstRegistered ? supplierState : null },
    });
  }
  return out;
}

async function persistInvoices(ctx: DemoCtx, plans: InvoicePlan[]): Promise<Map<string, string>> {
  const { db } = ctx;
  const ids = new Map<string, string>();
  const used = new Map<string, number>();
  for (const p of plans) {
    const split = p.gstRateBps > 0 ? gstSplit(p.taxablePaise, p.gstRateBps, p.supplierState, p.placeOfSupply) : { cgstPaise: 0n, sgstPaise: 0n, igstPaise: 0n, gstPaise: 0n };
    const total = p.taxablePaise + split.gstPaise;
    const id = uid('demo:invoice', `${p.issuerKey}:${p.number}`);
    ids.set(`${p.issuerKey}:${p.number}`, id);
    const lineRows = p.lines.map((l, position) => ({
      position: position + 1,
      description: l.description,
      sac: p.sac,
      quantity: l.quantity,
      unitPaise: l.unitPaise,
      amountPaise: l.unitPaise * BigInt(l.quantity),
      taxable: true,
    }));
    const data = {
      kind: p.kind,
      financialYear: p.fy,
      creatorId: p.creator?.id ?? null,
      brandId: p.brand?.id ?? null,
      brandName: p.brandName,
      campaignId: p.campaign?.id ?? null,
      issuedAt: p.issuedAt,
      dueAt: dateOnly(addDays(p.issuedAt, 15)),
      amountPaise: p.taxablePaise,
      nonTaxablePaise: 0n,
      cgstPaise: split.cgstPaise,
      sgstPaise: split.sgstPaise,
      igstPaise: split.igstPaise,
      gstPaise: split.gstPaise,
      totalPaise: total,
      creditAppliedPaise: p.creditAppliedPaise,
      amountPaidPaise: p.amountPaidPaise,
      status: p.status,
      placeOfSupply: p.placeOfSupply,
      supplierGstin: p.supplierGstin,
      supplier: json(p.supplier),
      recipientGstin: p.recipientGstin,
      billToAddress: p.billTo,
      billToStateCode: p.placeOfSupply,
      sacCode: p.sac,
      lineItems: json(lineRows.map((l) => ({ position: l.position, description: l.description, sac: l.sac, quantity: l.quantity, unitPaise: l.unitPaise.toString(), amountPaise: l.amountPaise.toString(), taxable: true }))),
      notes: p.notes,
      paidAt: p.paidAt,
      voidedAt: p.status === 'void' ? addDays(p.issuedAt, 3) : null,
      createdById: p.createdById,
    };
    const saved = await db.invoice.upsert({
      where: { issuerKey_number: { issuerKey: p.issuerKey, number: p.number } },
      create: { id, issuerKey: p.issuerKey, number: p.number, createdAt: p.issuedAt, ...data },
      update: data,
      select: { id: true },
    });
    ids.set(`${p.issuerKey}:${p.number}`, saved.id);
    await db.invoiceLine.deleteMany({ where: { invoiceId: saved.id } });
    await db.invoiceLine.createMany({ data: lineRows.map((l) => ({ ...l, invoiceId: saved.id })) });
    const seriesKey = p.kind === 'brand' ? `${process.env.INVOICE_PREFIX?.trim() || 'VP'}:${p.fy}` : `${p.issuerKey}:${p.fy}`;
    used.set(seriesKey, Math.max(used.get(seriesKey) ?? 0, Number(p.number.split('/')[2] ?? '0')));
  }
  for (const [key, n] of used) await bumpSequence(ctx, key, n);
  ctx.log('invoices', plans.length);
  ctx.log('invoice_lines', plans.reduce((s, p) => s + p.lines.length, 0));
  return ids;
}

async function seedPaymentOrders(ctx: DemoCtx, plans: InvoicePlan[], invoiceIds: Map<string, string>): Promise<void> {
  const { db } = ctx;
  const rotation: Array<'created' | 'attempted' | 'authorized' | 'failed' | 'expired'> = ['created', 'attempted', 'authorized', 'failed', 'expired'];
  let n = 0;
  let pendingIdx = 0;
  let refundedDone = false;
  for (const p of plans) {
    if (p.kind !== 'brand' || !p.brand || p.status === 'draft') continue;
    const r = makeRng(`order:${p.number}`);
    const invoiceId = invoiceIds.get(`${p.issuerKey}:${p.number}`) ?? null;
    const split = gstSplit(p.taxablePaise, p.gstRateBps, p.supplierState, p.placeOfSupply);
    const total = p.taxablePaise + split.gstPaise - p.creditAppliedPaise;
    type OrderStatus = 'created' | 'attempted' | 'authorized' | 'paid' | 'failed' | 'expired' | 'refunded';
    let status = 'created' as OrderStatus;
    if (p.status === 'paid') status = 'paid';
    else if (p.status === 'void') status = refundedDone ? 'expired' : 'refunded';
    else status = rotation[pendingIdx++ % rotation.length] as OrderStatus;
    if (status === 'refunded') refundedDone = true;
    const provider = r.chance(0.25) ? ('cashfree' as const) : ('razorpay' as const);
    const settled = status === 'paid' || status === 'refunded';
    const providerOrderId = `order_demo_${r.hex(14)}`;
    const payer = p.brand.members.find((m) => m.role === 'finance') ?? p.brand.owner;
    const data = {
      brandId: p.brand.id,
      invoiceId,
      provider,
      kind: 'order',
      providerOrderId,
      providerPaymentId: settled || status === 'authorized' || status === 'failed' ? `pay_demo_${r.hex(14)}` : null,
      paymentSessionId: provider === 'cashfree' ? `session_demo_${r.hex(20)}` : null,
      amountPaise: total,
      allocatedPaise: settled ? total : 0n,
      currency: 'INR',
      status,
      mode: 'test' as const,
      method: settled || status === 'authorized' || status === 'failed' ? r.pick(['upi', 'card', 'netbanking'] as const) : null,
      failureReason: status === 'failed' ? 'Payment declined by the issuing bank.' : null,
      signatureVerified: settled,
      receipt: p.number,
      notes: json({ demo: true, invoice: p.number }),
      idempotencyKey: `demo:order:${p.number}`,
      createdById: payer.userId,
      paidAt: settled ? (p.paidAt ?? addDays(p.issuedAt, 5)) : null,
    };
    await db.paymentOrder.upsert({
      where: { idempotencyKey: `demo:order:${p.number}` },
      create: { id: uid('demo:payment_order', p.number), createdAt: p.issuedAt, ...data },
      update: data,
    });
    n++;
  }
  const brands = ctx.brands.slice(0, 3);
  for (const [i, b] of brands.entries()) {
    const r = makeRng(`va:${b.key}`);
    const providerRef = `va_demo_${r.hex(12)}`;
    const data = {
      brandId: b.id,
      provider: 'razorpay' as const,
      providerRef,
      accountNumber: `2323${r.digits(10)}`,
      ifsc: 'RAZR0000001',
      vpa: `velvet.${b.key.replace('_', '')}${i}@demo`,
      status: 'active',
      mode: 'test' as const,
      createdById: ctx.staff['finance']?.userId ?? null,
    };
    const id = uid('demo:virtual_account', b.key);
    const existing = await db.virtualAccount.findUnique({ where: { id }, select: { id: true } });
    if (existing) await db.virtualAccount.update({ where: { id }, data: { status: 'active' } });
    else await db.virtualAccount.create({ data: { id, ...data } });
  }
  ctx.log('payment_orders', n);
  ctx.log('virtual_accounts', brands.length);
}

async function seedDiscrepancies(ctx: DemoCtx, payouts: PayoutPlan[], invoiceIds: Map<string, string>, brandInvoices: InvoicePlan[]): Promise<void> {
  const { db } = ctx;
  const finance = ctx.staff['finance']?.userId ?? null;
  const approver = ctx.staff['super_admin']?.userId ?? finance;
  const candidates = payouts.filter((p) => p.app.creator.kycStatus === 'verified');
  const pick = (status: PayoutStatus[], skip: Set<string>): PayoutPlan | undefined => candidates.find((p) => status.includes(p.status) && !skip.has(p.key));
  const used = new Set<string>();
  const plan: Array<{ n: number; discStatus: 'open' | 'resolved' | 'waived'; penStatus: 'pending' | 'applied' | 'waived' | 'refunded'; payoutStatuses: PayoutStatus[] }> = [
    { n: 1, discStatus: 'open', penStatus: 'pending', payoutStatuses: ['queued', 'processing', 'on_hold', 'paid'] },
    { n: 2, discStatus: 'resolved', penStatus: 'applied', payoutStatuses: ['paid'] },
    { n: 3, discStatus: 'waived', penStatus: 'waived', payoutStatuses: ['paid', 'processing', 'queued'] },
    { n: 4, discStatus: 'resolved', penStatus: 'refunded', payoutStatuses: ['paid'] },
  ];
  let created = 0;
  for (const d of plan) {
    const src = pick(d.payoutStatuses, used) ?? candidates.find((p) => !used.has(p.key));
    if (!src) continue;
    used.add(src.key);
    const r = makeRng(`discrepancy:${d.n}`);
    const creator = src.app.creator;
    const brand = src.app.campaign.brand;
    const declared = src.grossPaise;
    let creatorRate = creator.ratePaise;
    if (creatorRate <= declared) creatorRate = declared + applyBps(declared, r.int(1500, 3500));
    const diff = creatorRate - declared;
    const id = uid('demo:discrepancy', `d${d.n}`);
    const adjustment = d.discStatus === 'resolved';
    const adjPayoutId = adjustment ? uid('demo:payout', `adjustment:d${d.n}`) : null;
    const createdAt = addDays(ctx.anchor, -r.int(4, 30));
    const data = {
      applicationId: src.app.id,
      campaignId: src.app.campaign.id,
      creatorId: creator.id,
      brandId: brand.id,
      creatorRatePaise: creatorRate,
      declaredRatePaise: declared,
      differencePaise: diff,
      status: d.discStatus,
      note: d.discStatus === 'open' ? 'Creator quoted a higher rate than the amount declared by the brand.' : d.discStatus === 'waived' ? 'Waived after brand and creator agreed on the declared rate.' : 'Rate difference settled with an adjustment payout.',
      adjustmentPayoutId: adjPayoutId,
      raisedById: finance,
      resolvedById: d.discStatus === 'open' ? null : approver,
      resolvedAt: d.discStatus === 'open' ? null : addDays(createdAt, 3),
    };
    await db.discrepancy.upsert({ where: { id }, create: { id, createdAt, ...data }, update: data });

    if (adjustment && adjPayoutId) {
      const split = computePayout(diff, 1000, diff >= 5_000_000n ? 1000 : 0);
      const paidAt = addDays(createdAt, 5);
      const pdata = {
        kind: 'adjustment',
        creatorId: creator.id,
        applicationId: null,
        campaignId: src.app.campaign.id,
        campaignTitle: `${src.app.campaign.title} (rate adjustment)`,
        discrepancyId: id,
        payoutAccountId: null,
        grossPaise: diff,
        commissionBps: 1000,
        commissionPaise: split.commissionPaise,
        tdsSection: diff >= 5_000_000n ? '194J' : null,
        tdsBps: diff >= 5_000_000n ? 1000 : 0,
        tdsPaise: split.tdsPaise,
        netPaise: split.netPaise,
        financialYear: financialYear(paidAt),
        status: 'paid' as const,
        liveAt: null,
        expectedAt: dateOnly(paidAt),
        paidAt,
        utr: `UTRDEMO${r.digits(10)}`,
        provider: 'razorpay' as const,
        providerPayoutId: `pout_demo_${r.hex(14)}`,
        mode: 'test' as const,
        attempts: 1,
      };
      const idem = `demo:payout:adjustment:d${d.n}`;
      await db.payout.upsert({ where: { idempotencyKey: idem }, create: { id: adjPayoutId, idempotencyKey: idem, createdAt: paidAt, ...pdata }, update: pdata });
    }

    const penaltyId = uid('demo:penalty', `d${d.n}`);
    const penaltyAmount = applyBps(diff, 1000) + 100n;
    const pen = {
      discrepancyId: id,
      brandId: brand.id,
      creatorId: creator.id,
      amountPaise: penaltyAmount,
      status: d.penStatus,
      refundRef: d.penStatus === 'refunded' ? `rfnd_demo_${r.hex(12)}` : null,
      note: d.penStatus === 'waived' ? 'Penalty waived with the discrepancy.' : 'Penalty for declaring a rate below the agreed creator rate.',
      appliedAt: d.penStatus === 'applied' || d.penStatus === 'refunded' ? addDays(createdAt, 4) : null,
    };
    await db.penalty.upsert({ where: { id: penaltyId }, create: { id: penaltyId, createdAt, ...pen }, update: pen });

    if (d.penStatus === 'applied' || d.penStatus === 'refunded') {
      const fy = financialYear(createdAt);
      const number = `CN/${fy}/${String(d.n).padStart(4, '0')}`;
      const cgst = brand.stateCode === '27' ? applyBps(penaltyAmount, 900) : 0n;
      const igst = brand.stateCode === '27' ? 0n : applyBps(penaltyAmount, 1800);
      const target = brandInvoices.find((i) => i.brand?.id === brand.id && i.status !== 'void' && i.status !== 'draft');
      const cnId = uid('demo:credit_note', `d${d.n}`);
      const cn = {
        number,
        financialYear: fy,
        brandId: brand.id,
        invoiceId: target ? (invoiceIds.get(`${target.issuerKey}:${target.number}`) ?? null) : null,
        appliedInvoiceId: d.penStatus === 'applied' && target ? (invoiceIds.get(`${target.issuerKey}:${target.number}`) ?? null) : null,
        penaltyId,
        reason: 'Penalty adjustment for rate discrepancy',
        taxablePaise: penaltyAmount,
        cgstPaise: cgst,
        sgstPaise: cgst,
        igstPaise: igst,
        totalPaise: penaltyAmount + cgst + cgst + igst,
        status: d.penStatus === 'applied' ? 'applied' : 'issued',
        issuedAt: addDays(createdAt, 4),
        appliedAt: d.penStatus === 'applied' ? addDays(createdAt, 5) : null,
        createdById: finance,
      };
      await db.creditNote.upsert({ where: { id: cnId }, create: { id: cnId, ...cn }, update: cn });
      await db.penalty.update({ where: { id: penaltyId }, data: { creditNoteId: cnId } });
      await bumpSequence(ctx, `${process.env.INVOICE_PREFIX?.trim() || 'VP'}CN:${fy}`, d.n);
    }
    created++;
  }
  ctx.log('discrepancies', created);
}

async function seedFeeRules(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const finance = ctx.staff['finance']?.userId ?? null;
  const rules: Array<{
    key: string;
    scope: 'creator_payout' | 'brand_agency' | 'gst' | 'tds';
    name: string;
    campaignType: 'paid' | 'barter' | null;
    mode: string;
    percentBps: number;
    flatPaise: bigint;
    minProductValuePaise: bigint | null;
    brandId: string | null;
    params: object;
    active: boolean;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  }> = [
    { key: 'brand_paid_override', scope: 'brand_agency', name: 'Agency fee (paid) negotiated', campaignType: 'paid', mode: 'percent', percentBps: 1100, flatPaise: 0n, minProductValuePaise: null, brandId: ctx.brands[1]?.id ?? null, params: {}, active: true, effectiveFrom: addDays(ctx.anchor, -90), effectiveTo: null },
    { key: 'brand_barter_flat', scope: 'brand_agency', name: 'Barter execution fee negotiated', campaignType: 'barter', mode: 'flat', percentBps: 0, flatPaise: 250_000n, minProductValuePaise: 1_000_000n, brandId: ctx.brands[2]?.id ?? null, params: {}, active: true, effectiveFrom: addDays(ctx.anchor, -60), effectiveTo: null },
    { key: 'hist_paid', scope: 'brand_agency', name: 'Agency fee (paid)', campaignType: 'paid', mode: 'percent', percentBps: 1200, flatPaise: 0n, minProductValuePaise: null, brandId: null, params: {}, active: false, effectiveFrom: addDays(ctx.anchor, -400), effectiveTo: addDays(ctx.anchor, -200) },
    { key: 'hist_barter', scope: 'brand_agency', name: 'Agency fee (barter)', campaignType: 'barter', mode: 'percent', percentBps: 800, flatPaise: 0n, minProductValuePaise: null, brandId: null, params: {}, active: false, effectiveFrom: addDays(ctx.anchor, -400), effectiveTo: addDays(ctx.anchor, -200) },
    { key: 'hist_creator', scope: 'creator_payout', name: 'Creator payout commission', campaignType: null, mode: 'percent', percentBps: 1200, flatPaise: 0n, minProductValuePaise: null, brandId: null, params: {}, active: false, effectiveFrom: addDays(ctx.anchor, -400), effectiveTo: addDays(ctx.anchor, -200) },
    { key: 'hist_tds', scope: 'tds', name: 'TDS 194J', campaignType: null, mode: 'percent', percentBps: 1000, flatPaise: 0n, minProductValuePaise: null, brandId: null, params: { section: '194J', inoperativeRateBps: 2000, thresholdPaise: '3000000' }, active: false, effectiveFrom: addDays(ctx.anchor, -400), effectiveTo: addDays(ctx.anchor, -200) },
  ];
  let n = 0;
  for (const rule of rules) {
    if (rule.brandId === null && (rule.key === 'brand_paid_override' || rule.key === 'brand_barter_flat')) continue;
    const id = uid('demo:fee_rule', rule.key);
    const data = {
      scope: rule.scope,
      name: rule.name,
      campaignType: rule.campaignType,
      mode: rule.mode,
      percentBps: rule.percentBps,
      flatPaise: rule.flatPaise,
      minProductValuePaise: rule.minProductValuePaise,
      brandId: rule.brandId,
      params: json(rule.params),
      version: 1,
      active: rule.active,
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: rule.effectiveTo,
      createdById: finance,
    };
    await db.feeRule.upsert({ where: { id }, create: { id, ...data }, update: data });
    n++;
  }
  ctx.log('fee_rules', n);
}

async function seedWebhooks(ctx: DemoCtx): Promise<void> {
  const rows = [
    { provider: 'razorpay', eventId: 'evt_demo_001', eventType: 'payment.captured', signatureValid: true, status: 'processed' as const, error: null },
    { provider: 'razorpay', eventId: 'evt_demo_002', eventType: 'payment.failed', signatureValid: true, status: 'processed' as const, error: null },
    { provider: 'razorpay', eventId: 'evt_demo_003', eventType: 'payout.processed', signatureValid: true, status: 'processed' as const, error: null },
    { provider: 'razorpay', eventId: 'evt_demo_004', eventType: 'payout.reversed', signatureValid: true, status: 'failed' as const, error: 'Payout not found for provider reference' },
    { provider: 'cashfree', eventId: 'evt_demo_005', eventType: 'PAYMENT_SUCCESS_WEBHOOK', signatureValid: true, status: 'ignored' as const, error: null },
    { provider: 'signzy', eventId: 'evt_demo_006', eventType: 'kyc.completed', signatureValid: false, status: 'received' as const, error: null },
  ];
  for (const [i, w] of rows.entries()) {
    const receivedAt = addHours(ctx.anchor, -(i * 9 + 2));
    await ctx.db.webhookEvent.upsert({
      where: { provider_eventId: { provider: w.provider, eventId: w.eventId } },
      create: { id: uid('demo:webhook_event', w.eventId), ...w, payload: json({ demo: true, id: w.eventId }), attempts: w.status === 'failed' ? 3 : 1, receivedAt, processedAt: w.status === 'received' ? null : addHours(receivedAt, 0.01) },
      update: { status: w.status, error: w.error },
    });
  }
  ctx.log('webhook_events', rows.length);
}

export async function seedMoneyDemo(ctx: DemoCtx): Promise<void> {
  const accounts = await seedKyc(ctx);
  const payouts = await seedPayouts(ctx, accounts);
  const brandInvoices = buildBrandInvoices(ctx);
  const creatorInvoices = buildCreatorInvoices(ctx, payouts);
  const all = [...brandInvoices, ...creatorInvoices];
  const ids = await persistInvoices(ctx, all);
  await seedPaymentOrders(ctx, brandInvoices, ids);
  await seedDiscrepancies(ctx, payouts, ids, brandInvoices);
  await seedFeeRules(ctx);
  await seedWebhooks(ctx);
}
