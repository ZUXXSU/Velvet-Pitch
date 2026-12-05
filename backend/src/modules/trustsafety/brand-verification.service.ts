import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { UploadsService } from '../core/uploads/uploads.service.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand } from '../marketplace/access.js';
import { GSTIN_REGEX, isValidGstin } from '../money/domain/money-math.js';
import { NAME_MATCH_THRESHOLD, nameMatchScore } from '../money/domain/name-match.js';
import { ProviderRouter } from '../money/integrations/provider-router.js';
import type { BrandVerificationBody } from './trustsafety.schemas.js';

export const CIN_REGEX = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;

const STATE_CODES = new Set([...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97', '99']);

export interface GstinCheck {
  valid: boolean;
  formatOk: boolean;
  checksumOk: boolean;
  stateOk: boolean;
  stateCode: string | null;
  pan: string | null;
  reason?: string;
}

export function checkGstin(raw: string): GstinCheck {
  const g = raw.trim().toUpperCase();
  const formatOk = GSTIN_REGEX.test(g);
  const checksumOk = formatOk && isValidGstin(g);
  const stateCode = /^\d{2}/.test(g) ? g.slice(0, 2) : null;
  const stateOk = !!stateCode && STATE_CODES.has(stateCode);
  const valid = formatOk && checksumOk && stateOk;
  const reason = !formatOk ? 'GSTIN must be 15 characters like 27AAPFU0939F1ZV' : !stateOk ? 'Unknown state code' : !checksumOk ? 'GSTIN check digit does not match' : undefined;
  return { valid, formatOk, checksumOk, stateOk, stateCode, pan: formatOk ? g.slice(2, 12) : null, ...(reason ? { reason } : {}) };
}

@Injectable()
export class BrandVerificationService {
  private readonly log = new Logger(BrandVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly uploads: UploadsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly router: ProviderRouter,
  ) {}

  private dto(r: { id: string; brandId: string; gstin: string; cin: string | null; legalName: string | null; documents: unknown; checks: unknown; providerResult: unknown; status: string; reason: string | null; createdAt: Date; decidedAt: Date | null }) {
    const docs = (Array.isArray(r.documents) ? r.documents : []) as { type: string; key: string; name: string }[];
    return {
      id: r.id,
      brandId: r.brandId,
      gstin: r.gstin,
      cin: r.cin,
      legalName: r.legalName,
      documents: docs.map((d, index) => ({ index, type: d.type, name: d.name })),
      checks: r.checks,
      provider: r.providerResult,
      status: r.status,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
    };
  }

  async status(user: AuthUser) {
    const { brandId } = requireBrand(user);
    const [latest, brand] = await Promise.all([
      this.prisma.brandVerificationRequest.findFirst({ where: { brandId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.brand.findUnique({ where: { id: brandId }, select: { verified: true, verifiedAt: true, gstin: true, legalName: true, name: true } }),
    ]);
    return { latest: latest ? this.dto(latest) : null, verified: !!brand?.verified, verifiedAt: brand?.verifiedAt?.toISOString() ?? null, gstin: brand?.gstin ?? null, legalName: brand?.legalName ?? brand?.name ?? null };
  }

  async submit(user: AuthUser, body: BrandVerificationBody) {
    const { brandId, userId } = requireBrand(user, ['owner', 'finance']);
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { name: true, legalName: true, verified: true } });
    if (!brand) throw new AppError('BRAND_NOT_FOUND', 'Brand not found', 404);
    const pending = await this.prisma.brandVerificationRequest.findFirst({ where: { brandId, status: 'pending' } });
    if (pending) throw new AppError('VERIFICATION_PENDING', 'A verification request is already under review', 409);
    const gstin = body.gstin.trim().toUpperCase();
    const cin = body.cin?.trim().toUpperCase() || null;
    const g = checkGstin(gstin);
    if (!g.valid) throw new AppError('GSTIN_INVALID', g.reason ?? 'Invalid GSTIN', 422, { ...g });
    if (cin && !CIN_REGEX.test(cin)) throw new AppError('CIN_INVALID', 'CIN must be 21 characters like U74999MH2020PTC123456', 422);
    const taken = await this.prisma.brand.findFirst({ where: { gstin, id: { not: brandId } }, select: { id: true } });
    if (taken) throw new AppError('GSTIN_IN_USE', 'This GSTIN is registered to another brand', 409);
    const docs: { type: string; key: string; name: string }[] = [];
    for (const d of body.documents) {
      await this.uploads.consume(userId, d.key, 'brand_document', { type: 'brand', id: brandId });
      docs.push({ type: d.type, key: d.key, name: d.name });
    }
    const hasCert = docs.some((d) => d.type === 'gst_certificate');
    const claimedName = (body.legalName ?? brand.legalName ?? brand.name).trim();
    let provider: Record<string, unknown> = { attempted: false };
    try {
      const { result, route } = await this.router.run('kyc_gstin', (r) => this.router.kyc(r.provider).verifyGstin({ gstin }, r.mode));
      const active = result.valid && (!result.gstStatus || /active/i.test(result.gstStatus));
      const score = result.legalName ? Math.max(nameMatchScore(result.legalName, claimedName), result.tradeName ? nameMatchScore(result.tradeName, claimedName) : 0) : 0;
      provider = { attempted: true, provider: route.provider, mode: route.mode, valid: result.valid, active, gstStatus: result.gstStatus ?? null, legalName: result.legalName ?? null, tradeName: result.tradeName ?? null, nameScore: Math.round(score * 100) / 100, ref: result.ref ?? null };
    } catch (err) {
      provider = { attempted: true, error: (err as Error).message.slice(0, 200) };
      this.log.warn(`gstin provider check failed: ${(err as Error).message}`);
    }
    const nameOk = provider.active === true && typeof provider.nameScore === 'number' && provider.nameScore >= NAME_MATCH_THRESHOLD;
    const checks = { gstinFormat: g.formatOk, gstinChecksum: g.checksumOk, stateCode: g.stateCode, cinFormat: cin ? true : null, gstCertificate: hasCert, providerActive: provider.active ?? null, nameMatch: provider.attempted && !provider.error ? nameOk : null };
    const auto = g.valid && hasCert && nameOk;
    const reasons = [!hasCert && 'GST certificate missing', provider.error && 'Verification provider unavailable', provider.active === false && 'GSTIN not active at provider', provider.active === true && !nameOk && 'Legal name does not match GST records'].filter(Boolean).join('; ');
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.brandVerificationRequest.create({
        data: { brandId, gstin, cin, legalName: claimedName, documents: docs, checks, providerResult: provider as object, status: auto ? 'auto_approved' : 'pending', reason: auto ? null : reasons || 'Manual review', submittedById: userId, decidedAt: auto ? new Date() : null },
      });
      if (auto) await tx.brand.update({ where: { id: brandId }, data: { verified: true, verifiedAt: new Date(), gstin, legalName: (provider.legalName as string | null) ?? claimedName, stateCode: g.stateCode } });
      return r;
    });
    await this.audit.record({ actorId: userId, action: auto ? 'brand_verification.auto_approved' : 'brand_verification.submitted', entityType: 'brand', entityId: brandId, after: { requestId: row.id, status: row.status, checks } });
    return this.dto(row);
  }

  async adminList(q: { status?: string; page: number; pageSize: number }) {
    const where = q.status ? { status: q.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.brandVerificationRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.brandVerificationRequest.count({ where }),
    ]);
    const brands = await this.prisma.brand.findMany({ where: { id: { in: rows.map((r) => r.brandId) } }, select: { id: true, name: true, logoUrl: true, verified: true } });
    const map = new Map(brands.map((b) => [b.id, b]));
    return { data: rows.map((r) => ({ ...this.dto(r), brandName: map.get(r.brandId)?.name ?? '', brandLogoUrl: map.get(r.brandId)?.logoUrl ?? null, brandVerified: !!map.get(r.brandId)?.verified })), meta: { page: q.page, pageSize: q.pageSize, total } };
  }

  async decide(id: string, decision: 'approve' | 'reject', actorId: string, reason?: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM brand_verification_requests WHERE id = ${id}::uuid FOR UPDATE`;
      const r = await tx.brandVerificationRequest.findUnique({ where: { id } });
      if (!r) throw new AppError('NOT_FOUND', 'Verification request not found', 404);
      if (r.status !== 'pending') throw new AppError('ALREADY_DECIDED', `Request is ${r.status}`, 409);
      if (decision === 'reject' && !reason) throw new AppError('REASON_REQUIRED', 'Give a reason for rejection', 422);
      const updated = await tx.brandVerificationRequest.update({ where: { id }, data: { status: decision === 'approve' ? 'approved' : 'rejected', reason: reason ?? null, reviewedById: actorId, decidedAt: new Date() } });
      if (decision === 'approve') {
        const taken = await tx.brand.findFirst({ where: { gstin: r.gstin, id: { not: r.brandId } }, select: { id: true } });
        if (taken) throw new AppError('GSTIN_IN_USE', 'This GSTIN is registered to another brand', 409);
        await tx.brand.update({ where: { id: r.brandId }, data: { verified: true, verifiedAt: new Date(), verifiedById: actorId, gstin: r.gstin, legalName: r.legalName ?? undefined, stateCode: r.gstin.slice(0, 2) } });
      }
      return updated;
    });
    await this.audit.record({ actorId, action: `brand_verification.${decision}`, entityType: 'brand', entityId: out.brandId, after: { requestId: id, reason } });
    const members = await this.prisma.brandMember.findMany({ where: { brandId: out.brandId, removedAt: null, role: { in: ['owner', 'finance'] } }, select: { userId: true } });
    await this.notifications
      .notifyMany(members.map((m) => m.userId), { type: 'system', title: decision === 'approve' ? 'Your brand is verified' : 'Verification needs attention', body: decision === 'approve' ? 'Your verified badge is now live.' : `Reason: ${reason}`, deepLink: '/trust/verify', channels: ['push'] })
      .catch(() => 0);
    return this.dto(out);
  }

  async documentUrl(id: string, index: number, actorId: string) {
    const r = await this.prisma.brandVerificationRequest.findUnique({ where: { id } });
    const docs = (Array.isArray(r?.documents) ? r!.documents : []) as { key: string; name: string }[];
    const d = docs[index];
    if (!r || !d) throw new AppError('NOT_FOUND', 'Document not found', 404);
    await this.audit.record({ actorId, action: 'brand_verification.document_view', entityType: 'brand', entityId: r.brandId, after: { requestId: id, index } });
    return { url: await this.storage.presignGet({ bucket: 'private', key: d.key, ttlSec: 300, downloadName: d.name }) };
  }
}
