import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { AuditService } from '../core/audit/audit.service.js';
import { ErasureService } from './erasure.service.js';
import { PrivacyMailerService } from './privacy-mailer.service.js';
import { PrivacyService } from './privacy.service.js';
import { IncidentsService } from './incidents.service.js';
import { ERASURE_NOTICE_HOURS, LOG_RETENTION_MIN_DAYS, PRIVACY_JOBS, RETENTION_QUEUE } from './privacy.constants.js';

interface Policy {
  entity: string;
  fieldGroup: string;
  ttlDays: number;
  action: string;
  notifyUser: boolean;
  description: string | null;
}

const SWEEP_CRON = '0 1 * * *';
const SWEEP_TZ = 'Asia/Kolkata';
const BATCH = 200;
const DEFAULT_POLICIES: Policy[] = [
  { entity: 'otp_challenge', fieldGroup: 'auth', ttlDays: 1, action: 'delete', notifyUser: false, description: '[otp_challenges]' },
  { entity: 'session', fieldGroup: 'auth', ttlDays: 30, action: 'delete', notifyUser: false, description: '[sessions]' },
];

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000);
}

function policyKey(p: Policy) {
  const m = p.description?.match(/^\[([a-z0-9_]+)\]/);
  return m?.[1] ?? `${p.entity}.${p.fieldGroup}`;
}

@Injectable()
export class RetentionService implements OnModuleInit {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly registry: JobRegistry,
    private readonly audit: AuditService,
    private readonly erasure: ErasureService,
    private readonly mailer: PrivacyMailerService,
    private readonly privacy: PrivacyService,
    private readonly incidents: IncidentsService,
  ) {}

  onModuleInit() {
    this.registry.registerScheduler({ queue: RETENTION_QUEUE, id: PRIVACY_JOBS.sweep, name: PRIVACY_JOBS.sweep, pattern: SWEEP_CRON, tz: SWEEP_TZ });
    this.registry.register(RETENTION_QUEUE, PRIVACY_JOBS.sweep, () => this.sweep());
    this.registry.register(RETENTION_QUEUE, PRIVACY_JOBS.consentWithdrawn, (data) =>
      this.onConsentWithdrawn(data as { userId: string; purposeKey: string; withdrawnAt?: string }),
    );
    this.registry.register(RETENTION_QUEUE, PRIVACY_JOBS.accessExport, (data) =>
      this.privacy.runAccessExportJob(data as { dsrId: string; userId: string; jobId?: string }),
    );
    this.registry.register(RETENTION_QUEUE, PRIVACY_JOBS.incidentNotify, (data) => this.incidents.notifyUsersJob(data as { incidentId: string; actorId?: string }));
  }

  async sweep() {
    const started = Date.now();
    const stored = (await this.prisma.retentionPolicy.findMany({ where: { active: true } })) as Policy[];
    const policies = [...stored, ...DEFAULT_POLICIES.filter((d) => !stored.some((s) => s.entity === d.entity))];
    const summary: Record<string, number> = {};

    for (const p of policies) {
      const key = policyKey(p);
      try {
        summary[key] = await this.applyPolicy(p, key);
      } catch (err) {
        this.logger.error({ err, policy: key }, 'Retention policy failed');
        summary[key] = -1;
      }
    }

    await this.prisma.retentionLog.create({
      data: { action: 'sweep', count: Object.values(summary).filter((n) => n > 0).reduce((a, b) => a + b, 0), details: { summary, durationMs: Date.now() - started } },
    });
    return summary;
  }

  private async applyPolicy(p: Policy, key: string): Promise<number> {
    switch (p.entity) {
      case 'user':
        return this.inactiveAccounts(p, key);
      case 'otp_challenge': {
        const res = await this.prisma.otpChallenge.deleteMany({ where: { expiresAt: { lt: daysAgo(p.ttlDays) } } });
        return this.log(key, 'purge_otp', 'otp_challenge', res.count);
      }
      case 'session': {
        const cutoff = daysAgo(p.ttlDays);
        const res = await this.prisma.authSession.deleteMany({
          where: { OR: [{ revokedAt: { lt: cutoff } }, { expiresAt: { lt: cutoff } }] },
        });
        const tokens = await this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
        return this.log(key, 'purge_sessions', 'auth_session', res.count + tokens.count);
      }
      case 'kyc_document':
        return this.purgeKycFiles(p, key);
      case 'dsr_export':
        return this.purgeDsrExports(p, key);
      case 'finance': {
        const res = await this.prisma.legalHold.deleteMany({ where: { holdUntil: { lt: new Date() } } });
        return this.log(key, 'release_legal_holds', 'legal_hold', res.count);
      }
      case 'audit_log': {
        const days = Math.max(p.ttlDays, LOG_RETENTION_MIN_DAYS);
        const res = await this.prisma.retentionLog.deleteMany({ where: { createdAt: { lt: daysAgo(days) }, action: { not: 'erase_user' } } });
        return res.count;
      }
      case 'consent':
        return 0;
      default:
        this.logger.warn({ entity: p.entity }, 'No retention handler for entity');
        return 0;
    }
  }

  private async inactiveAccounts(p: Policy, key: string): Promise<number> {
    const cutoff = daysAgo(p.ttlDays);
    let processed = 0;

    const due = await this.prisma.erasureNotice.findMany({
      where: { erasedAt: null, cancelledAt: null, eraseAfter: { lte: new Date() } },
      take: BATCH,
      select: { id: true, userId: true, noticeSentAt: true, user: { select: { lastActiveAt: true, lastLoginAt: true, status: true } } },
    });
    for (const n of due) {
      const last = maxDate(n.user.lastActiveAt, n.user.lastLoginAt);
      if ((last && last > n.noticeSentAt) || n.user.status === 'deleted') {
        await this.prisma.erasureNotice.update({ where: { id: n.id }, data: { cancelledAt: new Date() } });
        continue;
      }
      const recipient = await this.mailer.resolveRecipient(n.userId);
      await this.erasure.eraseUser(n.userId, { reason: 'inactivity', policyKey: key });
      if (recipient) {
        await this.mailer.sendTo(recipient.email, {
          subject: 'Your personal data has been erased',
          heading: 'Your personal data has been erased',
          paragraphs: [
            `Under our retention policy, your inactive Velvet Pitch account and its personal data were erased on ${new Date().toISOString().slice(0, 10)}.`,
            'Records we must keep by law (invoices, payouts and TDS, for 8 years) are retained under a legal hold and are not used for any other purpose.',
          ],
        });
      }
      processed += 1;
    }

    if (!p.notifyUser) {
      const direct = await this.prisma.user.findMany({
        where: this.inactiveWhere(cutoff),
        take: BATCH,
        select: { id: true },
      });
      for (const u of direct) {
        await this.erasure.eraseUser(u.id, { reason: 'inactivity', policyKey: key });
        processed += 1;
      }
      return processed;
    }

    const candidates = await this.prisma.user.findMany({
      where: { ...this.inactiveWhere(cutoff), erasureNotices: { none: { erasedAt: null, cancelledAt: null } } },
      take: BATCH,
      select: { id: true },
    });
    const eraseAfter = new Date(Date.now() + ERASURE_NOTICE_HOURS * 3_600_000);
    for (const u of candidates) {
      const sent = await this.mailer.sendToUser(u.id, {
        subject: 'Your account will be erased in 48 hours',
        heading: 'Your account will be erased in 48 hours',
        paragraphs: [
          `Your Velvet Pitch account has been inactive for a long time. Under our retention policy, your personal data will be erased after ${eraseAfter.toISOString().replace('T', ' ').slice(0, 16)} UTC.`,
          'To keep your account, simply log in before then.',
          'Financial records (invoices, payouts, TDS) are retained for 8 years as required by law.',
        ],
        url: `${this.mailer.webUrl}/login/`,
        ctaLabel: 'Log in to keep my account',
      });
      await this.prisma.erasureNotice.create({
        data: { userId: u.id, reason: sent ? 'inactivity' : 'inactivity_no_email', eraseAfter },
      });
      processed += 1;
    }
    return this.log(key, 'erasure_notices', 'user', processed);
  }

  private inactiveWhere(cutoff: Date) {
    return {
      status: { in: ['active' as const, 'pending' as const, 'suspended' as const] },
      kind: { in: ['creator' as const, 'brand_member' as const] },
      deletedAt: null,
      createdAt: { lt: cutoff },
      AND: [
        { OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: cutoff } }] },
        { OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: cutoff } }] },
      ],
      dsrRequests: { none: { status: { in: ['open' as const, 'in_progress' as const] } } },
    };
  }

  private async purgeKycFiles(p: Policy, key: string): Promise<number> {
    const cutoff = daysAgo(p.ttlDays);
    const docs = await this.prisma.kycDocument.findMany({
      where: {
        fileKey: { not: null },
        OR: [{ purgeAfter: { lt: new Date() } }, { status: { in: ['verified', 'rejected'] }, updatedAt: { lt: cutoff }, purgeAfter: null }],
      },
      take: BATCH,
      select: { id: true, fileKey: true },
    });
    let count = 0;
    for (const d of docs) {
      try {
        await this.storage.deleteObject('private', d.fileKey!);
        await this.prisma.kycDocument.update({ where: { id: d.id }, data: { fileKey: null } });
        count += 1;
      } catch (err) {
        this.logger.warn({ err, id: d.id }, 'Failed to purge KYC file');
      }
    }
    return this.log(key, 'purge_kyc_files', 'kyc_document', count);
  }

  private async purgeDsrExports(p: Policy, key: string): Promise<number> {
    const rows = await this.prisma.dsrRequest.findMany({
      where: { type: 'access', resultKey: { not: null }, completedAt: { lt: daysAgo(p.ttlDays) } },
      take: BATCH,
      select: { id: true, resultKey: true },
    });
    let count = 0;
    for (const r of rows) {
      try {
        await this.storage.deleteObject('private', r.resultKey!);
      } catch (err) {
        this.logger.warn({ err, id: r.id }, 'Failed to delete DSR export');
      }
      await this.prisma.dsrRequest.update({ where: { id: r.id }, data: { resultKey: null } });
      count += 1;
    }
    return this.log(key, 'purge_dsr_exports', 'dsr_request', count);
  }

  async onConsentWithdrawn(data: { userId: string; purposeKey: string; withdrawnAt?: string }) {
    const still = await this.privacy.hasConsent(data.userId, data.purposeKey);
    if (still) return { skipped: 'regranted' };
    const details: Record<string, number> = {};

    switch (data.purposeKey) {
      case 'social_insights': {
        const creator = await this.prisma.creator.findUnique({ where: { userId: data.userId }, select: { id: true } });
        if (creator) {
          const accounts = await this.prisma.socialAccount.findMany({ where: { creatorId: creator.id }, select: { id: true } });
          const ids = accounts.map((a) => a.id);
          const tokens = await this.prisma.oauthToken.deleteMany({ where: { socialAccountId: { in: ids } } });
          const snaps = await this.prisma.profileSnapshot.deleteMany({ where: { socialAccountId: { in: ids } } });
          const disc = await this.prisma.socialAccount.updateMany({
            where: { id: { in: ids } },
            data: { connected: false, status: 'disconnected', disconnectedAt: new Date() },
          });
          details.tokens = tokens.count;
          details.snapshots = snaps.count;
          details.accounts = disc.count;
        }
        break;
      }
      case 'marketing':
      case 'analytics': {
        const current = await this.prisma.userSetting.findUnique({ where: { userId: data.userId }, select: { data: true } });
        const base = (current?.data && typeof current.data === 'object' && !Array.isArray(current.data) ? current.data : {}) as Record<string, unknown>;
        const notifications = (base.notifications && typeof base.notifications === 'object' ? base.notifications : {}) as Record<string, unknown>;
        const next =
          data.purposeKey === 'marketing'
            ? { ...base, notifications: { ...notifications, marketing: false } }
            : { ...base, analyticsOptOut: true };
        await this.prisma.userSetting.upsert({ where: { userId: data.userId }, update: { data: next }, create: { userId: data.userId, data: next } });
        details.settings = 1;
        break;
      }
      default:
        break;
    }

    await this.prisma.retentionLog.create({
      data: {
        policyKey: 'consent_withdrawn_data',
        action: `consent_withdrawn.${data.purposeKey}`,
        userId: data.userId,
        entityType: 'consent',
        count: Object.values(details).reduce((a, b) => a + b, 0),
        details,
      },
    });
    await this.audit.record({
      actorId: data.userId,
      action: 'consent.processing_stopped',
      entityType: 'user',
      entityId: data.userId,
      after: { purposeKey: data.purposeKey, ...details },
    });
    return details;
  }

  private async log(policyKeyValue: string, action: string, entityType: string, count: number) {
    if (count > 0) {
      await this.prisma.retentionLog.create({ data: { policyKey: policyKeyValue, action, entityType, count } });
    }
    return count;
  }
}

function maxDate(a: Date | null, b: Date | null) {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
