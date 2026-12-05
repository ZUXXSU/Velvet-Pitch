import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../../infra/queue/job-registry.js';
import { VERIFICATION_JOB, VERIFICATION_QUEUE, VerificationService } from './verification.service.js';

@Injectable()
export class TrustJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly verification: VerificationService,
  ) {}

  onModuleInit(): void {
    this.registry.register(VERIFICATION_QUEUE, VERIFICATION_JOB, async () => this.verification.runAll());
    this.registry.registerScheduler({ queue: VERIFICATION_QUEUE, id: `trust-${VERIFICATION_JOB}`, name: VERIFICATION_JOB, pattern: '30 2 * * *', tz: 'Asia/Kolkata' });
  }
}
