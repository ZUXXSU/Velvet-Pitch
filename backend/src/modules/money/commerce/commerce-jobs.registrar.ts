import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../../infra/queue/job-registry.js';
import { BoostsService } from './boosts.service.js';
import { GrowthService } from './growth.service.js';
import { LedgerService } from './ledger.service.js';
import { StoreService } from './store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';

export const COMMERCE_QUEUE = 'credits' as const;
export const COMMERCE_JOBS = {
  renewals: 'commerce-renewals',
  boosts: 'commerce-boosts',
  expiry: 'commerce-gem-expiry',
  abandoned: 'commerce-abandoned',
  referrals: 'commerce-referrals',
} as const;

const SCHEDULES = [
  { name: COMMERCE_JOBS.renewals, pattern: '5 * * * *' },
  { name: COMMERCE_JOBS.boosts, pattern: '*/15 * * * *' },
  { name: COMMERCE_JOBS.expiry, pattern: '15 1 * * *' },
  { name: COMMERCE_JOBS.abandoned, pattern: '20 * * * *' },
  { name: COMMERCE_JOBS.referrals, pattern: '40 * * * *' },
];

@Injectable()
export class CommerceJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly subscriptions: SubscriptionsService,
    private readonly boosts: BoostsService,
    private readonly ledger: LedgerService,
    private readonly store: StoreService,
    private readonly growth: GrowthService,
  ) {}

  onModuleInit(): void {
    this.registry.register(COMMERCE_QUEUE, COMMERCE_JOBS.renewals, async () => this.subscriptions.renewals());
    this.registry.register(COMMERCE_QUEUE, COMMERCE_JOBS.boosts, async () => this.boosts.tick());
    this.registry.register(COMMERCE_QUEUE, COMMERCE_JOBS.expiry, async () => ({ expired: await this.ledger.expireLots() }));
    this.registry.register(COMMERCE_QUEUE, COMMERCE_JOBS.abandoned, async () => this.store.remindAbandoned());
    this.registry.register(COMMERCE_QUEUE, COMMERCE_JOBS.referrals, async () => ({ rewarded: await this.growth.settleReferrals() }));
    for (const s of SCHEDULES) this.registry.registerScheduler({ queue: COMMERCE_QUEUE, id: `commerce-${s.name}`, name: s.name, pattern: s.pattern, tz: 'Asia/Kolkata' });
  }
}
