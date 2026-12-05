import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { AUDIENCE_JOB, AUDIENCE_QUEUE, AudienceQualityService } from './audience-quality.service.js';
import { ESCROW_JOB, ESCROW_QUEUE, EscrowService } from './escrow.service.js';

@Injectable()
export class TrustSafetyJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly audience: AudienceQualityService,
    private readonly escrow: EscrowService,
  ) {}

  onModuleInit(): void {
    this.registry.register(AUDIENCE_QUEUE, AUDIENCE_JOB, async () => this.audience.runAll());
    this.registry.registerScheduler({ queue: AUDIENCE_QUEUE, id: `trustsafety-${AUDIENCE_JOB}`, name: AUDIENCE_JOB, pattern: '15 3 * * *', tz: 'Asia/Kolkata' });
    this.registry.register(ESCROW_QUEUE, ESCROW_JOB, async () => this.escrow.runAll());
    this.registry.registerScheduler({ queue: ESCROW_QUEUE, id: `trustsafety-${ESCROW_JOB}`, name: ESCROW_JOB, pattern: '*/15 * * * *', tz: 'Asia/Kolkata' });
  }
}
