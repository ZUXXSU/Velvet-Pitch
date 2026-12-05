import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { QueueService } from '../../infra/queue/queue.service.js';
import { AuditService } from '../core/audit/audit.service.js';
import { JobsService } from '../core/jobs/jobs.service.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ErasureService } from './erasure.service.js';
import { PrivacyMailerService } from './privacy-mailer.service.js';
import {
  ADULT_AGE,
  DSR_DUE_DAYS,
  DSR_EXPORT_URL_TTL_SEC,
  DSR_SLA_DAYS,
  PRIVACY_JOBS,
  REQUIRED_PURPOSES,
  RETENTION_QUEUE,
} from './privacy.constants.js';
import type {
  AdminDsrQuery,
  ConsentGrant,
  DsrComplete,
  DsrCreate,
  GuardianConsentCreate,
  GuardianDecision,
  GuardianQuery,
  NoticeQuery,
} from './privacy.schemas.js';

type DsrWhere = Prisma.DsrRequestWhereInput;

interface DsrRow {
  id: string;
  userId: string;
  type: string;
  status: string;
  details: string;
  dueAt: Date;
  slaDueAt: Date | null;
  acknowledgedAt: Date | null;
  exportJobId: string | null;
  legalHold: boolean;
  handledById: string | null;
  resultKey: string | null;
  resolution: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

const DSR_TYPE_LABEL: Record<string, string> = {
  access: 'data access',
  correction: 'correction',
  erasure: 'erasure',
  grievance: 'grievance',
  nominate: 'nomination',
};

function addDays(d: Date, days: number) {
  return new Date(d.getTime() + days * 86_400_000);
}

export function ageOn(dob: Date, at = new Date()): number {
  let age = at.getUTCFullYear() - dob.getUTCFullYear();
  const m = at.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && at.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age;
}

@Injectable()
export class PrivacyService {
  private readonly logger = new Logger(PrivacyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly storage: StorageService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly notifications: NotificationService,
    private readonly erasure: ErasureService,
    private readonly mailer: PrivacyMailerService,
    private readonly config: ConfigService,
  ) {}

  private grievanceOfficer(): { name: string; email: string } {
    return { name: this.config.get('GRIEVANCE_OFFICER_NAME'), email: this.config.get('GRIEVANCE_OFFICER_EMAIL') };
  }

  private noticeUrl(): string {
    return this.config.get('PRIVACY_NOTICE_URL') ?? `${String(this.config.get('PUBLIC_WEB_URL')).replace(/\/+$/, '')}/privacy/`;
  }

  async notice(q: NoticeQuery) {
    const locale = q.locale ?? 'en';
    const current = await this.prisma.privacyNoticeVersion.findMany({
      where: { isCurrent: true, publishedAt: { not: null } },
      orderBy: { publishedAt: 'desc' },
    });
    const pick = current.find((n) => n.locale === locale) ?? current.find((n) => n.locale === 'en') ?? current[0];
    if (!pick) throw new AppError('NOTICE_NOT_FOUND', 'No privacy notice has been published', 404);
    const purposes = await this.prisma.consentPurpose.findMany({ where: { active: true }, orderBy: { position: 'asc' } });
    return {
      id: pick.id,
      version: pick.version,
      locale: pick.locale,
      title: pick.title,
      bodyMd: pick.bodyMd,
      publishedAt: pick.publishedAt?.toISOString(),
      availableLocales: [...new Set(current.filter((n) => n.version === pick.version).map((n) => n.locale))],
      purposes: purposes.map((p) => ({
        key: p.key,
        label: p.label,
        description: p.description,
        legalBasis: p.legalBasis,
        required: p.required,
      })),
      noticeUrl: this.noticeUrl(),
      grievanceOfficer: this.grievanceOfficer(),
    };
  }

  async consents(userId: string) {
    const [purposes, records] = await Promise.all([
      this.prisma.consentPurpose.findMany({ where: { active: true }, orderBy: { position: 'asc' } }),
      this.prisma.consentRecord.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    ]);
    const latest = new Map<string, (typeof records)[number]>();
    for (const r of records) if (!latest.has(r.purposeKey)) latest.set(r.purposeKey, r);
    return {
      data: purposes.map((p) => {
        const r = latest.get(p.key);
        const granted = !!r && r.action === 'granted';
        return {
          purposeKey: p.key,
          label: p.label,
          description: p.description,
          legalBasis: p.legalBasis,
          required: p.required,
          granted,
          grantedAt: granted ? r?.grantedAt.toISOString() : undefined,
          withdrawnAt: !granted && r?.withdrawnAt ? r.withdrawnAt.toISOString() : undefined,
        };
      }),
    };
  }

  async grantConsents(user: AuthUser, body: ConsentGrant, meta: { ip?: string; userAgent?: string }) {
    const keys = [...new Set(body.purposeKeys)];
    const purposes = await this.prisma.consentPurpose.findMany({ where: { key: { in: keys }, active: true }, select: { key: true } });
    const unknown = keys.filter((k) => !purposes.some((p) => p.key === k));
    if (unknown.length) throw new AppError('UNKNOWN_PURPOSE', 'Unknown consent purpose(s)', 422, { keys: unknown });

    const notice = await this.currentNoticeId(body.noticeVersion);
    const state = await this.latestState(user.userId, keys);
    const toGrant = keys.filter((k) => state.get(k) !== 'granted');
    const now = new Date();
    if (toGrant.length) {
      await this.prisma.consentRecord.createMany({
        data: toGrant.map((purposeKey) => ({
          userId: user.userId,
          purposeKey,
          noticeVersionId: notice,
          grantedAt: now,
          action: 'granted',
          channel: body.channel ?? 'app',
          ip: meta.ip ?? null,
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
        })),
      });
      await this.audit.record({ actorId: user.userId, action: 'consent.grant', entityType: 'user', entityId: user.userId, after: { purposes: toGrant }, ip: meta.ip });
    }
    return this.consents(user.userId);
  }

  async withdrawConsent(user: AuthUser, purposeKey: string, meta: { ip?: string; userAgent?: string }) {
    const purpose = await this.prisma.consentPurpose.findUnique({ where: { key: purposeKey } });
    if (!purpose) throw new AppError('UNKNOWN_PURPOSE', 'Unknown consent purpose', 404);
    if (purpose.required || REQUIRED_PURPOSES.has(purposeKey)) {
      throw new AppError(
        'PURPOSE_REQUIRED',
        'This purpose is needed to run your account or meet a legal obligation. Raise an erasure request to close your account.',
        409,
      );
    }
    const last = await this.prisma.consentRecord.findFirst({ where: { userId: user.userId, purposeKey }, orderBy: { createdAt: 'desc' } });
    if (!last || last.action !== 'granted') return this.consents(user.userId);

    const now = new Date();
    await this.prisma.consentRecord.create({
      data: {
        userId: user.userId,
        purposeKey,
        noticeVersionId: last.noticeVersionId,
        grantedAt: last.grantedAt,
        withdrawnAt: now,
        action: 'withdrawn',
        channel: last.channel,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 512) ?? null,
      },
    });
    await this.queue.enqueue(RETENTION_QUEUE, PRIVACY_JOBS.consentWithdrawn, { userId: user.userId, purposeKey, withdrawnAt: now.toISOString() });
    await this.audit.record({ actorId: user.userId, action: 'consent.withdraw', entityType: 'user', entityId: user.userId, after: { purposeKey }, ip: meta.ip });
    await this.mailer.sendToUser(user.userId, {
      subject: 'Consent withdrawn',
      heading: 'Consent withdrawn',
      paragraphs: [
        `You withdrew consent for "${purpose.label}" on ${now.toISOString().slice(0, 10)}.`,
        'We have stopped this processing and will delete data held only for this purpose. You can give consent again at any time in Settings → Privacy.',
      ],
    });
    return this.consents(user.userId);
  }

  async hasConsent(userId: string, purposeKey: string): Promise<boolean> {
    const last = await this.prisma.consentRecord.findFirst({ where: { userId, purposeKey }, orderBy: { createdAt: 'desc' }, select: { action: true } });
    return last?.action === 'granted';
  }

  async createRequest(user: AuthUser, body: DsrCreate, ip?: string) {
    const open = await this.prisma.dsrRequest.findFirst({
      where: { userId: user.userId, type: body.type, status: { in: ['open', 'in_progress'] } },
      select: { id: true },
    });
    if (open) throw new AppError('DSR_ALREADY_OPEN', `You already have an open ${DSR_TYPE_LABEL[body.type]} request`, 409, { requestId: open.id });

    const now = new Date();
    const dsr = await this.prisma.dsrRequest.create({
      data: {
        userId: user.userId,
        type: body.type,
        details: body.details,
        dueAt: addDays(now, DSR_DUE_DAYS),
        slaDueAt: addDays(now, DSR_SLA_DAYS),
        status: body.type === 'access' ? 'in_progress' : 'open',
      },
    });

    let jobId: string | undefined;
    if (body.type === 'access') {
      jobId = await this.enqueueAccessExport(dsr.id, user.userId);
    }

    const acked = await this.mailer.sendToUser(user.userId, {
      subject: 'We received your privacy request',
      heading: 'We received your privacy request',
      paragraphs: [
        `We have received your ${DSR_TYPE_LABEL[body.type]} request (reference ${dsr.id}) on ${now.toISOString().slice(0, 10)}.`,
        `We aim to respond within ${DSR_SLA_DAYS} days and will respond no later than ${dsr.dueAt.toISOString().slice(0, 10)}. You can track the status in Settings → Privacy → Requests.`,
      ],
      url: `${this.mailer.webUrl}/settings/privacy/`,
      ctaLabel: 'View my requests',
    });
    const updated = await this.prisma.dsrRequest.update({
      where: { id: dsr.id },
      data: { ...(acked ? { acknowledgedAt: new Date() } : {}), ...(jobId ? { exportJobId: jobId } : {}) },
    });
    await this.audit.record({ actorId: user.userId, action: `dsr.create.${body.type}`, entityType: 'dsr_request', entityId: dsr.id, ip });
    return { ...this.toDsr(updated as DsrRow), jobId };
  }

  async myRequests(userId: string) {
    const rows = await this.prisma.dsrRequest.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return { data: rows.map((r) => this.toDsr(r as DsrRow)) };
  }

  async adminListDsr(q: AdminDsrQuery) {
    const and: DsrWhere[] = [];
    if (q.status) and.push({ status: q.status });
    if (q.type) and.push({ type: q.type });
    if (q.userId) and.push({ userId: q.userId });
    if (q.overdue) and.push({ status: { in: ['open', 'in_progress'] }, slaDueAt: { lt: new Date() } });
    const where: DsrWhere = and.length ? { AND: and } : {};
    const rows = await this.prisma.dsrRequest.findMany({
      where,
      orderBy: [{ dueAt: q.sort === '-dueAt' ? 'desc' : 'asc' }, { createdAt: 'asc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { user: { select: { id: true, name: true, kind: true, status: true } } },
    });
    const total = await this.prisma.dsrRequest.count({ where });
    return {
      data: rows.map((r) => ({ ...this.toDsr(r as DsrRow), user: { id: r.user.id, name: r.user.name, kind: r.user.kind, status: r.user.status } })),
      meta: { page: q.page, pageSize: q.pageSize, total },
    };
  }

  async adminCompleteDsr(id: string, body: DsrComplete, actor: AuthUser, ip?: string) {
    const dsr = (await this.prisma.dsrRequest.findUnique({ where: { id } })) as DsrRow | null;
    if (!dsr) throw new AppError('NOT_FOUND', 'Request not found', 404);
    if (dsr.status === 'completed' || dsr.status === 'rejected') throw new AppError('ALREADY_CLOSED', `Request is already ${dsr.status}`, 409);
    if (dsr.userId === actor.userId) throw new AppError('SELF_HANDLING', 'You cannot handle your own privacy request', 403);

    if (body.reject) {
      if (!body.resolution) throw new AppError('RESOLUTION_REQUIRED', 'A reason is required to reject a request', 422);
      const updated = await this.prisma.dsrRequest.update({
        where: { id },
        data: { status: 'rejected', resolution: body.resolution, handledById: actor.userId, completedAt: new Date() },
      });
      await this.audit.record({ actorId: actor.userId, action: 'dsr.reject', entityType: 'dsr_request', entityId: id, after: { resolution: body.resolution }, ip });
      await this.sendCompletion(updated as DsrRow, 'rejected');
      return this.toDsr(updated as DsrRow);
    }

    let resolution = body.resolution;
    let legalHold = dsr.legalHold;
    let evidence: Record<string, unknown> = {};
    switch (dsr.type) {
      case 'erasure': {
        await this.prisma.dsrRequest.update({ where: { id }, data: { status: 'in_progress', handledById: actor.userId } });
        const result = await this.erasure.eraseUser(dsr.userId, { actorId: actor.userId, reason: 'dsr_erasure', dsrId: id });
        legalHold = result.legalHold;
        evidence = { ...result };
        resolution ??= result.legalHold
          ? 'Your personal data has been erased. Invoices, payouts and tax records are retained for 8 years as required by law and are not used for any other purpose.'
          : 'Your personal data has been erased.';
        break;
      }
      case 'access': {
        if (!dsr.resultKey) {
          const key = await this.buildAccessExport(id, dsr.userId);
          evidence = { exportKey: key };
        }
        resolution ??= 'A copy of your personal data has been emailed to you.';
        break;
      }
      case 'correction': {
        if (!body.corrections && !resolution) {
          throw new AppError('RESOLUTION_REQUIRED', 'Provide corrections or a resolution note', 422);
        }
        if (body.corrections) evidence = { corrected: await this.applyCorrections(dsr.userId, body.corrections, actor.userId, ip) };
        resolution ??= 'Your details have been corrected.';
        break;
      }
      default: {
        if (!resolution) throw new AppError('RESOLUTION_REQUIRED', 'A resolution is required to close this request', 422);
      }
    }

    const updated = await this.prisma.dsrRequest.update({
      where: { id },
      data: {
        status: 'completed',
        resolution,
        legalHold,
        evidence: JSON.parse(JSON.stringify(evidence)) as Prisma.InputJsonValue,
        handledById: actor.userId,
        completedAt: new Date(),
      },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: `dsr.complete.${dsr.type}`,
      entityType: 'dsr_request',
      entityId: id,
      before: { status: dsr.status },
      after: { status: 'completed', legalHold, evidence },
      ip,
    });
    if (dsr.type !== 'access') await this.sendCompletion(updated as DsrRow, 'completed');
    return this.toDsr(updated as DsrRow);
  }

  async enqueueAccessExport(dsrId: string, userId: string): Promise<string> {
    const { jobId } = await this.jobs.create('dsr_access_export', userId, { dsrId });
    await this.queue.enqueue(RETENTION_QUEUE, PRIVACY_JOBS.accessExport, { dsrId, userId, jobId }, { jobId: `dsr-export-${dsrId}` });
    return jobId;
  }

  async runAccessExportJob(data: { dsrId: string; userId: string; jobId?: string }) {
    try {
      const key = await this.buildAccessExport(data.dsrId, data.userId);
      if (data.jobId) await this.jobs.complete(data.jobId, key);
      return { key };
    } catch (err) {
      if (data.jobId) await this.jobs.fail(data.jobId, err instanceof Error ? err.message : String(err));
      throw err;
    }
  }

  async buildAccessExport(dsrId: string, userId: string): Promise<string> {
    const bundle = await this.collectUserData(userId);
    const key = `dsr/${userId}/${dsrId}.json`;
    await this.storage.putObject('private', key, Buffer.from(JSON.stringify(bundle, bigintReplacer, 2), 'utf8'), 'application/json');
    const url = await this.storage.presignGet({ bucket: 'private', key, ttlSec: DSR_EXPORT_URL_TTL_SEC, downloadName: 'velvet-pitch-my-data.json' });
    const expiresAt = new Date(Date.now() + DSR_EXPORT_URL_TTL_SEC * 1000);
    await this.prisma.dsrRequest.update({
      where: { id: dsrId },
      data: { resultKey: key, status: 'completed', completedAt: new Date(), resolution: 'Data export delivered by email.' },
    });
    await this.prisma.piiAccessLog.create({
      data: { actorId: userId, subjectType: 'dsr_export', subjectId: userId, fields: Object.keys(bundle), reasonCode: 'dsr_access', expiresAt },
    });
    await this.mailer.sendToUser(userId, {
      subject: 'Your data export is ready',
      heading: 'Your data export is ready',
      paragraphs: [
        `The copy of your personal data you requested (reference ${dsrId}) is ready.`,
        `For your security this link expires on ${expiresAt.toISOString().replace('T', ' ').slice(0, 16)} UTC. If you did not ask for this, contact privacy@velvetpitch.in immediately.`,
      ],
      url,
      ctaLabel: 'Download my data',
    });
    await this.notifications.notify(userId, {
      type: 'system',
      title: 'Your data export is ready',
      body: 'We emailed you a secure download link.',
      deepLink: '/settings/privacy/',
      channels: ['push'],
    });
    await this.audit.record({ actorId: userId, action: 'dsr.access_export', entityType: 'dsr_request', entityId: dsrId, after: { key } });
    return key;
  }

  async isMinor(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { dateOfBirth: true, creator: { select: { isMinor: true } } } });
    if (!user) return false;
    if (user.dateOfBirth) return ageOn(user.dateOfBirth) < ADULT_AGE;
    return user.creator?.isMinor ?? false;
  }

  async isMinorBlocked(userId: string): Promise<boolean> {
    if (!(await this.isMinor(userId))) return false;
    const verified = await this.prisma.guardianConsent.findFirst({
      where: { childUserId: userId, status: 'verified', verifiedAt: { not: null }, revokedAt: null },
      select: { id: true },
    });
    return !verified;
  }

  async guardianStatus(userId: string) {
    const [minor, consents] = await Promise.all([
      this.isMinor(userId),
      this.prisma.guardianConsent.findMany({ where: { childUserId: userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    const blocked = minor && !consents.some((c) => c.status === 'verified' && !c.revokedAt);
    return {
      minor,
      blocked,
      consents: consents.map((c) => this.toGuardian(c)),
    };
  }

  async requestGuardianConsent(user: AuthUser, body: GuardianConsentCreate, ip?: string) {
    if (!(await this.isMinor(user.userId))) throw new AppError('NOT_A_MINOR', 'Guardian consent is only needed for users under 18', 422);
    const pending = await this.prisma.guardianConsent.findFirst({ where: { childUserId: user.userId, status: { in: ['pending', 'verified'] }, revokedAt: null } });
    if (pending?.status === 'verified') throw new AppError('ALREADY_VERIFIED', 'Guardian consent is already verified', 409);
    if (pending) {
      await this.prisma.guardianConsent.update({ where: { id: pending.id }, data: { status: 'revoked', revokedAt: new Date() } });
    }
    let guardianUserId: string | null = null;
    if (body.verificationMethod === 'existing_user') {
      const g = await this.prisma.user.findFirst({
        where: { OR: [{ email: body.guardianEmail }, { emailHash: this.crypto.blindIndexEmail(body.guardianEmail) }], status: 'active', deletedAt: null },
        select: { id: true, dateOfBirth: true },
      });
      if (!g) throw new AppError('GUARDIAN_NOT_FOUND', 'No active Velvet Pitch account found for this guardian email', 422);
      if (g.dateOfBirth && ageOn(g.dateOfBirth) < ADULT_AGE) throw new AppError('GUARDIAN_MINOR', 'Guardian must be an adult', 422);
      if (g.id === user.userId) throw new AppError('INVALID_GUARDIAN', 'You cannot be your own guardian', 422);
      guardianUserId = g.id;
    }
    const consent = await this.prisma.guardianConsent.create({
      data: {
        childUserId: user.userId,
        guardianName: body.guardianName,
        relationship: body.relationship,
        verificationMethod: body.verificationMethod,
        guardianUserId,
        guardianEmailEnc: await this.crypto.encrypt(body.guardianEmail),
        guardianPhoneEnc: body.guardianPhone ? await this.crypto.encrypt(body.guardianPhone) : null,
        artefactRef: body.artefactRef ?? null,
        status: 'pending',
      },
    });
    const child = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { name: true } });
    await this.mailer.sendTo(body.guardianEmail, {
      subject: 'Parent / guardian consent needed',
      heading: 'Parent / guardian consent needed',
      paragraphs: [
        `${child?.name ?? 'A young creator'} has registered on Velvet Pitch and is under 18. Under the Digital Personal Data Protection Act, 2023 we need verifiable consent from a parent or guardian before they can apply to campaigns or receive payouts.`,
        body.verificationMethod === 'digilocker_token'
          ? 'Our compliance team will verify your identity through DigiLocker. Please keep your DigiLocker account handy.'
          : 'Our compliance team will contact you through your Velvet Pitch account to confirm.',
        'We do not run targeted advertising or behavioural tracking on children.',
      ],
      url: this.mailer.privacyUrl,
      ctaLabel: 'Read our privacy notice',
    });
    await this.audit.record({ actorId: user.userId, action: 'guardian_consent.request', entityType: 'guardian_consent', entityId: consent.id, ip });
    return this.toGuardian(consent);
  }

  async adminListGuardian(q: GuardianQuery) {
    const where = { status: q.status };
    const [rows, total] = await Promise.all([
      this.prisma.guardianConsent.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { child: { select: { id: true, name: true, kind: true } } },
      }),
      this.prisma.guardianConsent.count({ where }),
    ]);
    return {
      data: rows.map((r) => ({ ...this.toGuardian(r), child: { id: r.child.id, name: r.child.name, kind: r.child.kind } })),
      meta: { page: q.page, pageSize: q.pageSize, total },
    };
  }

  async adminDecideGuardian(id: string, decision: 'verify' | 'reject', body: GuardianDecision, actor: AuthUser, ip?: string) {
    const c = await this.prisma.guardianConsent.findUnique({ where: { id } });
    if (!c) throw new AppError('NOT_FOUND', 'Guardian consent not found', 404);
    if (c.status !== 'pending') throw new AppError('ALREADY_DECIDED', `Consent is ${c.status}`, 409);
    if (decision === 'reject' && !body.reason) throw new AppError('REASON_REQUIRED', 'A reason is required', 422);
    const now = new Date();
    const updated = await this.prisma.guardianConsent.update({
      where: { id },
      data:
        decision === 'verify'
          ? { status: 'verified', verifiedAt: now, verifiedById: actor.userId, artefactRef: body.artefactRef ?? c.artefactRef }
          : { status: 'rejected', rejectReason: body.reason ?? null, verifiedById: actor.userId },
    });
    await this.audit.record({
      actorId: actor.userId,
      action: `guardian_consent.${decision}`,
      entityType: 'guardian_consent',
      entityId: id,
      after: { childUserId: c.childUserId, reason: body.reason },
      ip,
    });
    await this.notifications.notify(c.childUserId, {
      type: 'system',
      title: decision === 'verify' ? 'Guardian consent verified' : 'Guardian consent not verified',
      body:
        decision === 'verify'
          ? 'Your guardian consent is verified. You can now apply to campaigns and receive payouts.'
          : `We could not verify your guardian consent.${body.reason ? ` Reason: ${body.reason}` : ''} Please submit it again.`,
      deepLink: '/settings/privacy/',
      channels: ['push', 'email'],
    });
    return this.toGuardian(updated);
  }

  private async applyCorrections(userId: string, c: NonNullable<DsrComplete['corrections']>, actorId: string, ip?: string) {
    const fields: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const userData: { name?: string; dateOfBirth?: Date } = {};
      if (c.name) userData.name = c.name;
      if (c.dateOfBirth) userData.dateOfBirth = new Date(`${c.dateOfBirth}T00:00:00.000Z`);
      if (Object.keys(userData).length) {
        await tx.user.update({ where: { id: userId }, data: userData });
        fields.push(...Object.keys(userData));
      }
      const creatorData: { name?: string; city?: string; state?: string; isMinor?: boolean } = {};
      if (c.name) creatorData.name = c.name;
      if (c.city) creatorData.city = c.city;
      if (c.state) creatorData.state = c.state;
      if (userData.dateOfBirth) creatorData.isMinor = ageOn(userData.dateOfBirth) < ADULT_AGE;
      if (Object.keys(creatorData).length) {
        const res = await tx.creator.updateMany({ where: { userId }, data: creatorData });
        if (res.count) fields.push(...Object.keys(creatorData).filter((k) => !fields.includes(k)));
      }
    });
    await this.audit.record({ actorId, action: 'dsr.correction', entityType: 'user', entityId: userId, after: { fields }, ip });
    return fields;
  }

  private async collectUserData(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        kind: true,
        status: true,
        name: true,
        email: true,
        phone: true,
        dateOfBirth: true,
        locale: true,
        avatarUrl: true,
        mfaEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        settings: { select: { data: true } },
        brandMembers: { select: { brandId: true, role: true, joinedAt: true, removedAt: true, brand: { select: { name: true } } } },
        sessions: { select: { clientType: true, ip: true, userAgent: true, createdAt: true, lastUsedAt: true, revokedAt: true }, take: 100, orderBy: { createdAt: 'desc' } },
        consentRecords: { select: { purposeKey: true, action: true, grantedAt: true, withdrawnAt: true, channel: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        dsrRequests: { select: { id: true, type: true, status: true, createdAt: true, completedAt: true } },
        guardianConsents: { select: { guardianName: true, relationship: true, status: true, verifiedAt: true, createdAt: true } },
        notifications: { select: { type: true, title: true, body: true, createdAt: true, readAt: true }, take: 500, orderBy: { createdAt: 'desc' } },
        violations: { select: { kind: true, strike: true, note: true, createdAt: true } },
      },
    });
    if (!user) throw new AppError('NOT_FOUND', 'User not found', 404);

    const creator = await this.prisma.creator.findUnique({
      where: { userId },
      select: {
        id: true,
        name: true,
        handle: true,
        bio: true,
        categoryKey: true,
        tier: true,
        city: true,
        state: true,
        followers: true,
        engagementRate: true,
        avgViews: true,
        trustScore: true,
        premium: true,
        yearsExperience: true,
        ratePaise: true,
        kycStatus: true,
        collabs: true,
        createdAt: true,
        contact: { select: { emailEnc: true, phoneEnc: true, whatsappEnc: true } },
        languages: { select: { languageCode: true } },
        socialAccounts: { select: { platform: true, username: true, connected: true, followers: true, lastSyncedAt: true } },
        portfolio: { select: { brandName: true, title: true, type: true, link: true, views: true, likes: true } },
        applications: {
          select: {
            id: true,
            status: true,
            note: true,
            appliedAt: true,
            completedAt: true,
            liveLink: true,
            campaign: { select: { title: true, brand: { select: { name: true } } } },
            events: { select: { event: true, at: true } },
          },
        },
        wallet: { select: { balance: true, ledger: { select: { delta: true, reason: true, label: true, createdAt: true } } } },
        payouts: { select: { campaignTitle: true, grossPaise: true, commissionPaise: true, tdsPaise: true, netPaise: true, status: true, paidAt: true, utr: true } },
        invoices: { select: { number: true, brandName: true, issuedAt: true, amountPaise: true, gstPaise: true, totalPaise: true, status: true } },
        kycDocuments: { select: { type: true, status: true, last4: true, method: true, verifiedAt: true } },
        payoutAccounts: { select: { holderName: true, accountLast4: true, ifsc: true, bankName: true, verified: true } },
      },
    });

    let contact: Record<string, string | null> | undefined;
    if (creator?.contact) {
      contact = {
        email: await this.crypto.decrypt(creator.contact.emailEnc),
        phone: creator.contact.phoneEnc ? await this.crypto.decrypt(creator.contact.phoneEnc) : null,
        whatsapp: creator.contact.whatsappEnc ? await this.crypto.decrypt(creator.contact.whatsappEnc) : null,
      };
    }
    const accessLog = creator
      ? await this.prisma.piiAccessLog.findMany({
          where: { subjectType: 'creator_contact', subjectId: creator.id },
          select: { reasonCode: true, fields: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const { contact: _contact, ...creatorRest } = creator ?? { contact: null };
    return {
      generatedAt: new Date().toISOString(),
      controller: { name: 'Velvet Pitch', grievanceOfficer: this.grievanceOfficer().email, grievanceOfficerName: this.grievanceOfficer().name },
      account: user,
      creatorProfile: creator ? { ...creatorRest, contact } : undefined,
      contactAccessedByVelvetStaff: accessLog.map((a) => ({ reasonCode: a.reasonCode, fields: a.fields, at: a.createdAt.toISOString() })),
      sharedWith: [
        'Brands you applied to see your public creator profile (never your email, phone or WhatsApp).',
        'Payment and payout providers (Razorpay / Cashfree) for payouts and invoices.',
        'KYC verification vendors for PAN / DigiLocker / bank verification.',
        'Cloud hosting, email and messaging providers acting as processors.',
      ],
    };
  }

  private async sendCompletion(dsr: DsrRow, outcome: 'completed' | 'rejected') {
    await this.mailer.sendToUser(dsr.userId, {
      subject: outcome === 'completed' ? 'Your privacy request is complete' : 'Update on your privacy request',
      heading: outcome === 'completed' ? 'Your privacy request is complete' : 'Your privacy request was declined',
      paragraphs: [
        `Your ${DSR_TYPE_LABEL[dsr.type] ?? dsr.type} request (reference ${dsr.id}) was ${outcome} on ${(dsr.completedAt ?? new Date()).toISOString().slice(0, 10)}.`,
        ...(dsr.resolution ? [dsr.resolution] : []),
        'If you are not satisfied with the outcome you may raise a grievance with us or complain to the Data Protection Board of India.',
      ],
    });
  }

  private async latestState(userId: string, keys: string[]) {
    const rows = await this.prisma.consentRecord.findMany({
      where: { userId, purposeKey: { in: keys } },
      orderBy: { createdAt: 'desc' },
      select: { purposeKey: true, action: true },
    });
    const state = new Map<string, string>();
    for (const r of rows) if (!state.has(r.purposeKey)) state.set(r.purposeKey, r.action);
    return state;
  }

  private async currentNoticeId(version?: string): Promise<string | null> {
    const n = await this.prisma.privacyNoticeVersion.findFirst({
      where: version ? { version, locale: 'en' } : { isCurrent: true, locale: 'en' },
      orderBy: { publishedAt: 'desc' },
      select: { id: true },
    });
    return n?.id ?? null;
  }

  private toDsr(r: DsrRow) {
    const now = Date.now();
    const open = r.status === 'open' || r.status === 'in_progress';
    return {
      id: r.id,
      type: r.type,
      status: r.status,
      details: r.details,
      dueAt: r.dueAt.toISOString(),
      slaDueAt: r.slaDueAt?.toISOString(),
      overdue: open && r.dueAt.getTime() < now,
      slaBreached: open && !!r.slaDueAt && r.slaDueAt.getTime() < now,
      acknowledgedAt: r.acknowledgedAt?.toISOString(),
      exportJobId: r.exportJobId ?? undefined,
      legalHold: r.legalHold,
      resolution: r.resolution ?? undefined,
      handledById: r.handledById ?? undefined,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt?.toISOString(),
    };
  }

  private toGuardian(c: {
    id: string;
    guardianName: string;
    relationship: string;
    verificationMethod: string;
    status: string;
    artefactRef: string | null;
    verifiedAt: Date | null;
    rejectReason: string | null;
    revokedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: c.id,
      guardianName: c.guardianName,
      relationship: c.relationship,
      verificationMethod: c.verificationMethod,
      status: c.status,
      hasArtefact: !!c.artefactRef,
      verifiedAt: c.verifiedAt?.toISOString(),
      rejectReason: c.rejectReason ?? undefined,
      revokedAt: c.revokedAt?.toISOString(),
      createdAt: c.createdAt.toISOString(),
    };
  }
}

function bigintReplacer(_key: string, value: unknown) {
  return typeof value === 'bigint' ? Number(value) : value;
}
