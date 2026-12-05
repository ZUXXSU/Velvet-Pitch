import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { SAVED_SEARCH_JOB, SAVED_SEARCH_QUEUE, SavedSearchesService } from './saved-searches.service.js';

@Injectable()
export class DiscoveryJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly saved: SavedSearchesService,
  ) {}

  onModuleInit(): void {
    this.registry.register(SAVED_SEARCH_QUEUE, SAVED_SEARCH_JOB, async () => this.saved.runAlerts());
    this.registry.registerScheduler({ queue: SAVED_SEARCH_QUEUE, id: `discovery-${SAVED_SEARCH_JOB}`, name: SAVED_SEARCH_JOB, pattern: '*/30 * * * *', tz: 'Asia/Kolkata' });
  }
}
