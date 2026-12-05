import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import type { QueueName } from '../../infra/queue/queues.js';
import { StoriesService } from './stories.service.js';
import { TrendingService } from './trending.service.js';

export const NETWORK_QUEUE: QueueName = 'notify';
export const NETWORK_JOBS = { storiesExpire: 'stories-expire', trendingWeekly: 'trending-weekly' } as const;

@Injectable()
export class NetworkJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly stories: StoriesService,
    private readonly trending: TrendingService,
  ) {}

  onModuleInit(): void {
    this.registry.register(NETWORK_QUEUE, NETWORK_JOBS.storiesExpire, () => this.stories.expire());
    this.registry.register(NETWORK_QUEUE, NETWORK_JOBS.trendingWeekly, () => this.trending.snapshotWeek());
    this.registry.registerScheduler({ queue: NETWORK_QUEUE, id: NETWORK_JOBS.storiesExpire, name: NETWORK_JOBS.storiesExpire, pattern: '*/15 * * * *' });
    this.registry.registerScheduler({ queue: NETWORK_QUEUE, id: NETWORK_JOBS.trendingWeekly, name: NETWORK_JOBS.trendingWeekly, pattern: '10 0 * * 1' });
  }
}
