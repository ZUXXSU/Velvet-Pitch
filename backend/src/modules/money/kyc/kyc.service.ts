import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { StorageService } from '../../../infra/cloud/storage/storage.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { documentContainsUnmaskedAadhaar } from '../domain/aadhaar.js';
import { maskPan, toJson } from '../domain/money-math.js';
import { NAME_MATCH_THRESHOLD, nameMatchScore } from '../domain/name-match.js';
import { listResult, pageArgs } from '../dto/mappers.js';
import { ProviderRouter } from '../integrations/provider-router.js';
import type { BankValidationResult, BeneficiaryRefs, PaymentProviderKey, ProviderKey } from '../providers/provider.types.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import { MoneyNotifier } from '../shared/money-notifier.service.js';

type DocType = 'pan' | 'aadhaar' | 'bank_account' | 'cancelled_cheque' | 'gst';
type KycState = 'not_started' | 'pending' | 'verified' | 'rejected' | 'skipped';

const DOC_TYPES: DocType[] = ['pan', 'aadhaar', 'bank_account', 'cancelled_cheque', 'gst'];
const MAX_KYC_BYTES = 5 * 1024 * 1024;
const ALLOWED_KYC_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);
const RAW_AADHAAR_RETENTION_DAYS = 30;

export interface KycOverview {
  overallStatus: KycState;
  docs: { type: DocType; status: KycState; last4?: string; hasFile: boolean; rejectReason?: string; updatedAt?: string }[];
  payoutAccount?: { holderName: string; accountLast4: string; ifsc: string; verified: boolean };
}

@Injectable()
export class KycService {
  private readonly log = new Logger(KycService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly storage: StorageService,
    private readonly router: ProviderRouter,
    private readonly payouts: PayoutsService,
    private readonly notifier: MoneyNotifier,
    private readonly audit: AuditService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  async overview(creatorId: string): Promise<KycOverview> {
    const [creator, docs, account] = await Promise.all([
      this.prisma.creator.findUnique({ where: { id: creatorId }, select: { kycStatus: true } }),
      this.prisma.kycDocument.findMany({ where: { creatorId } }),
      this.prisma.payoutAccount.findFirst({ where: { creatorId, isPrimary: true, deletedAt: null } }),
    ]);
    const byType = new Map(docs.map((d) => [d.type as DocType, d]));
    return {
      overallStatus: (creator?.kycStatus ?? 'not_started') as KycState,
      docs: DOC_TYPES.map((type) => {
        const d = byType.get(type);
        return {
          type,
          status: (d?.status ?? 'not_started') as KycState,
          last4: d?.last4 ?? undefined,
          hasFile: !!d?.fileKey,
          rejectReason: d?.rejectReason ?? undefined,
          updatedAt: d?.updatedAt.toISOString(),
        };
      }),
      payoutAccount: account ? { holderName: account.holderName, accountLast4: account.accountLast4, ifsc: account.ifsc, verified: account.verified } : undefined,
    };
  }

  private async logVerification(creatorId: string, check: string, provider: string, mode: 'test' | 'live', status: 'pending' | 'success' | 'failed', ref?: string, score?: number, summary: Record<string, unknown> = {}, state?: string) {
    return this.prisma.kycVerification.create({
      data: { creatorId, check, provider, mode, status, providerRef: ref ?? null, score: score ?? null, summary: toJson(summary), state: state ?? null },
    });
  }

  private async touchOverall(creatorId: string): Promise<void> {
    const c = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { kycStatus: true } });
    if (c && (c.kycStatus === 'not_started' || c.kycStatus === 'rejected')) {
      await this.prisma.creator.update({ where: { id: creatorId }, data: { kycStatus: 'pending' } });
      await this.prisma.creatorKyc.upsert({ where: { creatorId }, create: { creatorId, status: 'pending' }, update: { status: 'pending' } });
    }
  }

  private async assertEditable(creatorId: string): Promise<void> {
    const k = await this.prisma.creatorKyc.findUnique({ where: { creatorId }, select: { status: true, submittedAt: true } });
    if (k?.status === 'verified') throw new AppError('KYC_LOCKED', 'KYC is verified; contact support to change details', 409);
  }

  async setPan(creatorId: string, userId: string, input: { pan: string; nameOnPan: string }) {
    await this.assertEditable(creatorId);
    const hash = this.crypto.blindIndex(input.pan);
    const clash = await this.prisma.kycDocument.findFirst({ where: { type: 'pan', numberHash: hash, creatorId: { not: creatorId } }, select: { id: true } });
    if (clash) throw new AppError('PAN_IN_USE', 'This PAN is already linked to another account', 409);
    const { result, route } = await this.router.run('kyc_pan', (r) => this.router.kyc(r.provider).verifyPan({ pan: input.pan, name: input.nameOnPan }, r.mode));
    const score = result.nameMatchScore ?? (result.registeredName ? nameMatchScore(result.registeredName, input.nameOnPan) : 0);
    const status: KycState = !result.valid ? 'rejected' : score >= NAME_MATCH_THRESHOLD ? 'verified' : 'pending';
    const rejectReason = !result.valid ? 'PAN could not be verified' : status === 'pending' ? 'Name on PAN does not match; under manual review' : null;
    const enc = await this.crypto.encrypt(input.pan);
    const data = {
      status,
      numberEnc: enc,
      numberHash: hash,
      last4: input.pan.slice(-4),
      nameOnDoc: input.nameOnPan,
      provider: route.provider,
      method: 'pan_api',
      vendorRef: result.ref ?? null,
      vendorResult: toJson({ panMasked: maskPan(input.pan), panStatus: result.panStatus, aadhaarSeeding: result.aadhaarSeeding, nameMatchScore: score }),
      rejectReason,
      submittedAt: new Date(),
      verifiedAt: status === 'verified' ? new Date() : null,
    };
    await this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId, type: 'pan' } }, create: { creatorId, type: 'pan', ...data }, update: data });
    await this.prisma.creatorKyc.upsert({
      where: { creatorId },
      create: { creatorId, status: 'pending', panStatus: result.panStatus, aadhaarSeeding: result.aadhaarSeeding },
      update: { panStatus: result.panStatus, aadhaarSeeding: result.aadhaarSeeding },
    });
    await this.logVerification(creatorId, 'pan', route.provider, route.mode, result.valid ? 'success' : 'failed', result.ref, score, { panStatus: result.panStatus, aadhaarSeeding: result.aadhaarSeeding });
    await this.touchOverall(creatorId);
    await this.audit.record({ actorId: userId, action: 'kyc.pan.submit', entityType: 'creator', entityId: creatorId, after: { status, provider: route.provider, panStatus: result.panStatus } });
    return this.overview(creatorId);
  }

  async startDigilocker(creatorId: string, userId: string): Promise<{ redirectUrl: string }> {
    await this.assertEditable(creatorId);
    const state = randomBytes(24).toString('base64url');
    const apiBase = (this.cfg.publicApiUrl ?? '').replace(/\/$/, '');
    const redirectUrl = `${apiBase}/v1/kyc/digilocker/callback?state=${encodeURIComponent(state)}`;
    const verificationId = `hcdl_${creatorId.replace(/-/g, '').slice(0, 16)}_${Date.now().toString(36)}`;
    const { result, route } = await this.router.run('kyc_digilocker', (r) => this.router.kyc(r.provider).digilockerSession({ verificationId, redirectUrl }, r.mode));
    await this.logVerification(creatorId, 'digilocker', route.provider, route.mode, 'pending', result.ref, undefined, { verificationId }, state);
    await this.audit.record({ actorId: userId, action: 'kyc.aadhaar.digilocker_start', entityType: 'creator', entityId: creatorId, after: { provider: route.provider } });
    return { redirectUrl: result.url };
  }

  async completeDigilocker(lookup: { state?: string; providerRef?: string; provider?: string }): Promise<{ status: 'success' | 'pending' | 'failed'; creatorId?: string }> {
    const v = lookup.state
      ? await this.prisma.kycVerification.findUnique({ where: { state: lookup.state } })
      : lookup.providerRef
        ? await this.prisma.kycVerification.findFirst({ where: { check: 'digilocker', providerRef: lookup.providerRef, ...(lookup.provider ? { provider: lookup.provider } : {}) }, orderBy: { createdAt: 'desc' } })
        : null;
    if (!v || v.check !== 'digilocker') return { status: 'failed' };
    if (v.status === 'success') return { status: 'success', creatorId: v.creatorId };
    if (Date.now() - v.createdAt.getTime() > 2 * 3600_000) {
      await this.prisma.kycVerification.update({ where: { id: v.id }, data: { status: 'failed', summary: toJson({ ...((v.summary ?? {}) as object), reason: 'EXPIRED' }) } });
      return { status: 'failed', creatorId: v.creatorId };
    }
    const verificationId = String(((v.summary ?? {}) as { verificationId?: string }).verificationId ?? '');
    const res = await this.router.kyc(v.provider).digilockerFetch({ verificationId, ref: v.providerRef }, v.mode);
    if (res.status === 'pending') return { status: 'pending', creatorId: v.creatorId };
    if (res.status === 'failed' || !res.aadhaarLast4) {
      await this.prisma.kycVerification.update({ where: { id: v.id }, data: { status: 'failed', summary: toJson({ verificationId, reason: res.reason ?? 'FAILED' }) } });
      return { status: 'failed', creatorId: v.creatorId };
    }
    const panDoc = await this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId: v.creatorId, type: 'pan' } }, select: { nameOnDoc: true } });
    const score = res.name && panDoc?.nameOnDoc ? nameMatchScore(res.name, panDoc.nameOnDoc) : undefined;
    const data = {
      status: 'verified' as const,
      last4: res.aadhaarLast4,
      provider: v.provider as ProviderKey,
      method: 'digilocker',
      vendorRef: res.ref ?? v.providerRef,
      vendorResult: toJson({ nameMatchScore: score }),
      rejectReason: null,
      fileKey: null,
      numberEnc: null,
      numberHash: null,
      submittedAt: new Date(),
      verifiedAt: new Date(),
    };
    await this.prisma.$transaction([
      this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId: v.creatorId, type: 'aadhaar' } }, create: { creatorId: v.creatorId, type: 'aadhaar', ...data }, update: data }),
      this.prisma.kycVerification.update({ where: { id: v.id }, data: { status: 'success', score: score ?? null, summary: toJson({ verificationId, last4: res.aadhaarLast4 }) } }),
    ]);
    await this.touchOverall(v.creatorId);
    return { status: 'success', creatorId: v.creatorId };
  }

  async putDocument(creatorId: string, userId: string, type: DocType, key: string) {
    await this.assertEditable(creatorId);
    const upload = await this.prisma.upload.findUnique({ where: { key } });
    if (!upload || upload.userId !== userId || upload.purpose !== 'kyc_document' || upload.bucket !== 'private') {
      throw new AppError('UPLOAD_NOT_FOUND', 'Upload not found', 404);
    }
    if (upload.status === 'rejected' || upload.status === 'deleted') throw new AppError('UPLOAD_REJECTED', 'Upload was rejected', 422);
    const head = await this.storage.headObject('private', key);
    if (!head) throw new AppError('UPLOAD_MISSING', 'Upload has not completed', 422);
    if (head.size > MAX_KYC_BYTES) {
      await this.storage.deleteObject('private', key).catch(() => undefined);
      throw new AppError('FILE_TOO_LARGE', 'KYC documents must be 5 MB or smaller', 422);
    }
    const contentType = head.contentType ?? upload.contentType;
    if (!ALLOWED_KYC_TYPES.has(contentType)) throw new AppError('UNSUPPORTED_FILE', 'Upload a PDF or image', 422);
    if (type === 'aadhaar') {
      const buf = await this.storage.getObject('private', key);
      if (documentContainsUnmaskedAadhaar(buf)) {
        await this.storage.deleteObject('private', key).catch(() => undefined);
        await this.prisma.upload.update({ where: { key }, data: { status: 'rejected' } });
        await this.audit.record({ actorId: userId, action: 'kyc.aadhaar.unmasked_rejected', entityType: 'creator', entityId: creatorId });
        throw new AppError('AADHAAR_UNMASKED', 'Upload a masked Aadhaar (only the last 4 digits visible) or use DigiLocker', 422);
      }
    }
    const existing = await this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId, type } } });
    const oldKey = existing?.fileKey;
    const data = {
      fileKey: key,
      status: existing?.status === 'verified' && type !== 'aadhaar' && type !== 'cancelled_cheque' ? ('verified' as const) : ('pending' as const),
      method: existing?.method ?? 'upload',
      rejectReason: null,
      submittedAt: new Date(),
      purgeAfter: type === 'aadhaar' ? new Date(Date.now() + RAW_AADHAAR_RETENTION_DAYS * 86_400_000) : null,
    };
    await this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId, type } }, create: { creatorId, type, ...data }, update: data });
    await this.prisma.upload.update({ where: { key }, data: { status: 'attached', entityType: 'kyc_document', entityId: creatorId, attachedAt: new Date() } });
    if (oldKey && oldKey !== key) await this.storage.deleteObject('private', oldKey).catch(() => undefined);
    await this.touchOverall(creatorId);
    await this.audit.record({ actorId: userId, action: 'kyc.document.upload', entityType: 'creator', entityId: creatorId, after: { type } });
    return this.overview(creatorId);
  }

  async setBank(creatorId: string, userId: string, input: { holderName: string; accountNumber: string; ifsc: string }) {
    await this.assertEditable(creatorId);
    const hash = this.crypto.blindIndex(`${input.ifsc}:${input.accountNumber}`);
    const clash = await this.prisma.payoutAccount.findFirst({ where: { accountNumberHash: hash, creatorId: { not: creatorId }, deletedAt: null }, select: { id: true } });
    if (clash) throw new AppError('BANK_ACCOUNT_IN_USE', 'This bank account is linked to another account', 409);
    const current = await this.prisma.payoutAccount.findFirst({ where: { creatorId, isPrimary: true, deletedAt: null } });
    let account = current;
    if (!current || current.accountNumberHash !== hash || current.holderName !== input.holderName) {
      const enc = await this.crypto.encrypt(input.accountNumber);
      account = await this.prisma.$transaction(async (tx) => {
        if (current) await tx.payoutAccount.update({ where: { id: current.id }, data: { isPrimary: false, deletedAt: new Date() } });
        return tx.payoutAccount.create({
          data: { creatorId, holderName: input.holderName, accountNumberEnc: enc, accountNumberHash: hash, accountLast4: input.accountNumber.slice(-4), ifsc: input.ifsc, isPrimary: true },
        });
      });
    }
    const acct = account!;
    const { result, route } = await this.router.run('bank_verification', (r) =>
      this.router.bankVerifier(r.provider).verify(
        { refId: creatorId, name: input.holderName, accountNumber: input.accountNumber, ifsc: input.ifsc, refs: (acct.providerRefs ?? {}) as BeneficiaryRefs },
        r.mode,
      ),
    );
    await this.applyBankResult(acct.id, route.provider, result, route.mode);
    await this.touchOverall(creatorId);
    await this.audit.record({ actorId: userId, action: 'kyc.bank.submit', entityType: 'creator', entityId: creatorId, after: { last4: acct.accountLast4, provider: route.provider, status: result.status } });
    return this.overview(creatorId);
  }

  async applyBankResult(accountId: string, provider: string, result: BankValidationResult & { refs?: BeneficiaryRefs }, mode: 'test' | 'live'): Promise<void> {
    const acct = await this.prisma.payoutAccount.findUnique({ where: { id: accountId } });
    if (!acct) return;
    const score = result.nameMatchScore ?? (result.registeredName ? nameMatchScore(result.registeredName, acct.holderName) : undefined);
    const verified = result.status === 'valid' && (score === undefined || score >= NAME_MATCH_THRESHOLD);
    const verificationStatus = result.status === 'pending' ? 'pending' : result.status === 'invalid' ? 'failed' : verified ? 'verified' : 'name_mismatch';
    await this.prisma.payoutAccount.update({
      where: { id: accountId },
      data: {
        verified,
        verifiedAt: verified ? new Date() : null,
        verificationStatus,
        registeredName: result.registeredName ?? null,
        nameMatchScore: score !== undefined ? Math.round(score * 100) : null,
        verificationProvider: provider as PaymentProviderKey,
        verificationRef: result.ref ?? null,
        ...(result.refs ? { providerRefs: result.refs as never } : {}),
      },
    });
    const docStatus: KycState = verified ? 'verified' : result.status === 'pending' || verificationStatus === 'name_mismatch' ? 'pending' : 'rejected';
    const doc = {
      status: docStatus,
      last4: acct.accountLast4,
      nameOnDoc: acct.holderName,
      provider: provider as ProviderKey,
      method: 'penny_drop',
      vendorRef: result.ref ?? null,
      vendorResult: toJson({ verificationStatus, nameMatchScore: score }),
      rejectReason: docStatus === 'rejected' ? (result.reason ?? 'Bank account could not be verified') : verificationStatus === 'name_mismatch' ? 'Account holder name does not match; under manual review' : null,
      submittedAt: new Date(),
      verifiedAt: verified ? new Date() : null,
    };
    await this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId: acct.creatorId, type: 'bank_account' } }, create: { creatorId: acct.creatorId, type: 'bank_account', ...doc }, update: doc });
    await this.logVerification(acct.creatorId, 'bank', provider, mode, result.status === 'pending' ? 'pending' : verified ? 'success' : 'failed', result.ref, score, { verificationStatus });
    if (verified) await this.payouts.releaseHolds(acct.creatorId);
  }

  async handleBankValidationEvent(provider: string, ref: string, result: BankValidationResult): Promise<boolean> {
    const acct = await this.prisma.payoutAccount.findFirst({ where: { verificationRef: ref, verificationProvider: provider as PaymentProviderKey, deletedAt: null } });
    if (!acct || acct.verificationStatus !== 'pending') return false;
    await this.applyBankResult(acct.id, provider, result, 'live');
    return true;
  }

  async setGst(creatorId: string, userId: string, input: { gstin: string } | { skip: true }) {
    await this.assertEditable(creatorId);
    if ('skip' in input) {
      const data = { status: 'skipped' as const, numberEnc: null, numberHash: null, last4: null, vendorResult: toJson({}), rejectReason: null, submittedAt: new Date() };
      await this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId, type: 'gst' } }, create: { creatorId, type: 'gst', ...data }, update: data });
      await this.prisma.creatorKyc.upsert({ where: { creatorId }, create: { creatorId, gstSkipped: true }, update: { gstSkipped: true } });
      await this.touchOverall(creatorId);
      return this.overview(creatorId);
    }
    const { result, route } = await this.router.run('kyc_gstin', (r) => this.router.kyc(r.provider).verifyGstin({ gstin: input.gstin }, r.mode));
    const active = result.valid && (!result.gstStatus || /active/i.test(result.gstStatus));
    const data = {
      status: (active ? 'verified' : 'rejected') as KycState,
      numberEnc: await this.crypto.encrypt(input.gstin),
      numberHash: this.crypto.blindIndex(input.gstin),
      last4: input.gstin.slice(-4),
      nameOnDoc: result.legalName ?? null,
      provider: route.provider,
      method: 'gstin_api',
      vendorRef: result.ref ?? null,
      vendorResult: toJson({ gstin: input.gstin, legalName: result.legalName, tradeName: result.tradeName, stateCode: result.stateCode, gstStatus: result.gstStatus }),
      rejectReason: active ? null : 'GSTIN is invalid or not active',
      submittedAt: new Date(),
      verifiedAt: active ? new Date() : null,
    };
    await this.prisma.kycDocument.upsert({ where: { creatorId_type: { creatorId, type: 'gst' } }, create: { creatorId, type: 'gst', ...data }, update: data });
    await this.prisma.creatorKyc.upsert({ where: { creatorId }, create: { creatorId, gstSkipped: false }, update: { gstSkipped: false } });
    await this.logVerification(creatorId, 'gstin', route.provider, route.mode, active ? 'success' : 'failed', result.ref, undefined, { stateCode: result.stateCode, gstStatus: result.gstStatus });
    await this.touchOverall(creatorId);
    await this.audit.record({ actorId: userId, action: 'kyc.gst.submit', entityType: 'creator', entityId: creatorId, after: { status: data.status } });
    return this.overview(creatorId);
  }

  async submit(creatorId: string, userId: string) {
    const docs = await this.prisma.kycDocument.findMany({ where: { creatorId } });
    const by = new Map(docs.map((d) => [d.type, d]));
    const missing: string[] = [];
    const pan = by.get('pan');
    if (!pan || pan.status === 'rejected' || pan.status === 'not_started') missing.push('pan');
    const bank = by.get('bank_account');
    if (!bank || bank.status === 'rejected' || bank.status === 'not_started') missing.push('bank_account');
    const aadhaar = by.get('aadhaar');
    if (this.cfg.kyc.requireAadhaar && (!aadhaar || aadhaar.status === 'rejected' || aadhaar.status === 'not_started')) missing.push('aadhaar');
    if (missing.length) throw new AppError('KYC_INCOMPLETE', 'Complete all required KYC steps before submitting', 422, { missing });
    await this.prisma.creatorKyc.upsert({
      where: { creatorId },
      create: { creatorId, status: 'pending', submittedAt: new Date() },
      update: { status: 'pending', submittedAt: new Date(), rejectReason: null },
    });
    await this.prisma.creator.update({ where: { id: creatorId }, data: { kycStatus: 'pending' } });
    await this.audit.record({ actorId: userId, action: 'kyc.submit', entityType: 'creator', entityId: creatorId });
    const allVerified = [pan, bank, ...(this.cfg.kyc.requireAadhaar ? [aadhaar] : [])].every((d) => d?.status === 'verified');
    if (this.cfg.kyc.autoApprove && allVerified) await this.decide(creatorId, 'approve', null, undefined);
    return this.overview(creatorId);
  }

  async adminList(q: { page?: number; pageSize?: number; status?: KycState }) {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where = q.status ? { kycStatus: q.status } : { kycStatus: { not: 'not_started' as const } };
    const [rows, total] = await Promise.all([
      this.prisma.creator.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true, handle: true, avatarUrl: true, kycStatus: true, tier: true, city: true },
      }),
      this.prisma.creator.count({ where }),
    ]);
    const ids = rows.map((r) => r.id);
    const [reviews, docs] = await Promise.all([
      this.prisma.creatorKyc.findMany({ where: { creatorId: { in: ids } } }),
      this.prisma.kycDocument.findMany({ where: { creatorId: { in: ids } }, select: { creatorId: true, type: true, status: true } }),
    ]);
    const reviewBy = new Map(reviews.map((r) => [r.creatorId, r]));
    return listResult(
      rows.map((c) => ({
        creatorId: c.id,
        name: c.name,
        handle: c.handle,
        avatarUrl: c.avatarUrl ?? undefined,
        tier: c.tier,
        city: c.city ?? undefined,
        overallStatus: c.kycStatus,
        submittedAt: reviewBy.get(c.id)?.submittedAt?.toISOString(),
        docs: docs.filter((d) => d.creatorId === c.id).map((d) => ({ type: d.type, status: d.status })),
      })),
      total,
      page,
      pageSize,
    );
  }

  async adminDetail(creatorId: string) {
    const [overview, creator, review, docs, verifications] = await Promise.all([
      this.overview(creatorId),
      this.prisma.creator.findUnique({ where: { id: creatorId }, select: { id: true, name: true, handle: true, avatarUrl: true } }),
      this.prisma.creatorKyc.findUnique({ where: { creatorId } }),
      this.prisma.kycDocument.findMany({ where: { creatorId } }),
      this.prisma.kycVerification.findMany({ where: { creatorId }, orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);
    if (!creator) throw new AppError('CREATOR_NOT_FOUND', 'Creator not found', 404);
    return {
      creator,
      ...overview,
      review: review
        ? { status: review.status, panStatus: review.panStatus, aadhaarSeeding: review.aadhaarSeeding, gstSkipped: review.gstSkipped, submittedAt: review.submittedAt?.toISOString(), decidedAt: review.decidedAt?.toISOString(), rejectReason: review.rejectReason }
        : null,
      documents: docs.map((d) => {
        const vr = (d.vendorResult ?? {}) as Record<string, unknown>;
        return {
          type: d.type,
          status: d.status,
          last4: d.last4 ?? undefined,
          masked: d.type === 'pan' ? (vr.panMasked as string | undefined) : d.type === 'aadhaar' && d.last4 ? `XXXX XXXX ${d.last4}` : d.type === 'gst' ? (vr.gstin as string | undefined) : undefined,
          nameOnDoc: d.nameOnDoc ?? undefined,
          method: d.method ?? undefined,
          provider: d.provider ?? undefined,
          hasFile: !!d.fileKey,
          nameMatchScore: typeof vr.nameMatchScore === 'number' ? vr.nameMatchScore : undefined,
          rejectReason: d.rejectReason ?? undefined,
          verifiedAt: d.verifiedAt?.toISOString(),
          updatedAt: d.updatedAt.toISOString(),
        };
      }),
      verifications: verifications.map((v) => ({ id: v.id, check: v.check, provider: v.provider, status: v.status, score: v.score ?? undefined, mode: v.mode, at: v.createdAt.toISOString() })),
    };
  }

  async documentViewUrl(creatorId: string, type: DocType, actorId: string, ip?: string) {
    const doc = await this.prisma.kycDocument.findUnique({ where: { creatorId_type: { creatorId, type } }, select: { fileKey: true } });
    if (!doc?.fileKey) throw new AppError('DOCUMENT_NOT_FOUND', 'No file uploaded for this document', 404);
    const ttlSec = 60;
    const url = await this.storage.presignGet({ bucket: 'private', key: doc.fileKey, ttlSec });
    await this.audit.record({ actorId, action: 'kyc.document.view', entityType: 'creator', entityId: creatorId, data: { type }, reasonCode: 'kyc_review', ip });
    return { url, expiresAt: new Date(Date.now() + ttlSec * 1000).toISOString() };
  }

  async decide(creatorId: string, action: 'approve' | 'reject', actorId: string | null, reason?: string, ip?: string) {
    const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { kycStatus: true } });
    if (!creator) throw new AppError('CREATOR_NOT_FOUND', 'Creator not found', 404);
    if (action === 'reject' && !reason) throw new AppError('REASON_REQUIRED', 'A reason is required to reject KYC', 400);
    if (action === 'approve') {
      const docs = await this.prisma.kycDocument.findMany({ where: { creatorId }, select: { type: true, status: true } });
      const st = new Map(docs.map((d) => [d.type, d.status]));
      if (st.get('pan') !== 'verified' && st.get('pan') !== 'pending') throw new AppError('KYC_INCOMPLETE', 'PAN is missing or rejected', 422);
      if (st.get('bank_account') !== 'verified' && st.get('bank_account') !== 'pending') throw new AppError('KYC_INCOMPLETE', 'Bank account is missing or rejected', 422);
    }
    const next: KycState = action === 'approve' ? 'verified' : 'rejected';
    await this.prisma.$transaction(async (tx) => {
      await tx.creator.update({ where: { id: creatorId }, data: { kycStatus: next } });
      await tx.creatorKyc.upsert({
        where: { creatorId },
        create: { creatorId, status: next, decidedAt: new Date(), decidedById: actorId, rejectReason: reason ?? null },
        update: { status: next, decidedAt: new Date(), decidedById: actorId, rejectReason: action === 'reject' ? reason : null },
      });
      if (action === 'approve') {
        await tx.kycDocument.updateMany({ where: { creatorId, status: 'pending' }, data: { status: 'verified', verifiedAt: new Date(), reviewedById: actorId } });
        await tx.payoutAccount.updateMany({ where: { creatorId, isPrimary: true, deletedAt: null, verificationStatus: 'name_mismatch' }, data: { verified: true, verifiedAt: new Date(), verificationStatus: 'verified' } });
      }
    });
    await this.audit.record({ actorId, actorType: actorId ? undefined : 'system', action: `kyc.${action}`, entityType: 'creator', entityId: creatorId, before: { status: creator.kycStatus }, after: { status: next, reason }, ip });
    if (action === 'approve') await this.payouts.releaseHolds(creatorId);
    await this.notifier.creator(creatorId, {
      type: 'kyc',
      title: action === 'approve' ? 'KYC verified' : 'KYC needs attention',
      body: action === 'approve' ? 'Your KYC is verified. Payouts will be released on schedule.' : `Your KYC was rejected: ${reason}`,
      deepLink: '/kyc',
      channels: ['push', 'email'],
    });
    return this.overview(creatorId);
  }

  async purgeExpiredAadhaarScans(): Promise<number> {
    const due = await this.prisma.kycDocument.findMany({ where: { type: 'aadhaar', purgeAfter: { lte: new Date() }, fileKey: { not: null } }, select: { id: true, fileKey: true, status: true } });
    for (const d of due) {
      if (d.status === 'pending') continue;
      await this.storage.deleteObject('private', d.fileKey!).catch((err: unknown) => this.log.warn(`purge ${d.id} failed: ${(err as Error).message}`));
      await this.prisma.kycDocument.update({ where: { id: d.id }, data: { fileKey: null, purgeAfter: null } });
    }
    return due.length;
  }
}
