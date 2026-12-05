import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { AuditService } from './audit/audit.service.js';
import { UploadsService } from './uploads/uploads.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export const CORE_JOBS = {
  idempotencyPurge: 'core.idempotency_purge',
  uploadPurge: 'core.upload_purge',
  otpPurge: 'core.otp_purge',
  auditVerify: 'core.audit_verify',
} as const;

@Injectable()
export class CoreJobs implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly idempotency: IdempotencyService,
    private readonly uploads: UploadsService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.registry.register('retention', CORE_JOBS.idempotencyPurge, async () => ({ deleted: await this.idempotency.purgeExpired() }));
    this.registry.register('retention', CORE_JOBS.uploadPurge, async () => ({ deleted: await this.uploads.purgeAbandoned(24) }));
    this.registry.register('retention', CORE_JOBS.otpPurge, async () => {
      const cutoff = new Date(Date.now() - 7 * 86_400_000);
      const [otp, sessions] = await Promise.all([
        this.prisma.otpChallenge.deleteMany({ where: { createdAt: { lt: cutoff } } }),
        this.prisma.authSession.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } }),
      ]);
      return { otp: otp.count, sessions: sessions.count };
    });
    this.registry.register('reconcile', CORE_JOBS.auditVerify, async () => {
      const result = await this.audit.verifyChain(50_000);
      if (!result.ok) throw new Error(`Audit chain broken at id ${result.brokenAt}`);
      return result;
    });
    this.registry.registerScheduler({ queue: 'retention', id: CORE_JOBS.idempotencyPurge, name: CORE_JOBS.idempotencyPurge, pattern: '15 3 * * *' });
    this.registry.registerScheduler({ queue: 'retention', id: CORE_JOBS.uploadPurge, name: CORE_JOBS.uploadPurge, pattern: '30 3 * * *' });
    this.registry.registerScheduler({ queue: 'retention', id: CORE_JOBS.otpPurge, name: CORE_JOBS.otpPurge, pattern: '45 3 * * *' });
    this.registry.registerScheduler({ queue: 'reconcile', id: CORE_JOBS.auditVerify, name: CORE_JOBS.auditVerify, pattern: '0 4 * * *' });
  }
}
