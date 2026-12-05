import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { previousMonth, ReferralBoardService } from './referral-board.service.js';

export const GROWTHPUSH_JOBS = { awards: 'growthpush.referral-awards' } as const;

@Injectable()
export class GrowthPushJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly board: ReferralBoardService,
  ) {}

  onModuleInit(): void {
    this.registry.register('credits', GROWTHPUSH_JOBS.awards, async () => this.board.award(previousMonth()));
    this.registry.registerScheduler({ queue: 'credits', id: 'growthpush-referral-awards', name: GROWTHPUSH_JOBS.awards, pattern: '30 0 1 * *', tz: 'Asia/Kolkata' });
  }
}
