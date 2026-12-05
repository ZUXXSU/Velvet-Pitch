import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import type { QueueName } from '../../infra/queue/queues.js';
import { IntelConfig } from './intel.config.js';
import { HashtagService } from './hashtags/hashtag.service.js';
import { MetricsService, type TrackPostJob } from './metrics/metrics.service.js';
import { ProfileSyncService } from './metrics/profile-sync.service.js';
import { SocialService } from './social/social.service.js';
import { BenchmarksService } from './trust/benchmarks.service.js';
import { TrustService } from './trust/trust.service.js';

export const INTEL_QUEUE: QueueName = 'metrics';
export const TRUST_QUEUE: QueueName = 'trust';
export const HASHTAG_QUEUE: QueueName = 'hashtags';

export const INTEL_JOBS = {
  trackPost: 'track-post',
  metricsPoll: 'metrics-poll',
  tokenRefresh: 'token-refresh',
  profileSync: 'profile-sync',
  trustNightly: 'trust-nightly',
  tierBenchmarks: 'tier-benchmarks',
  hashtagRefresh: 'hashtag-refresh',
} as const;

const SCHEDULES: Array<{ queue: QueueName; name: string; pattern: string }> = [
  { queue: INTEL_QUEUE, name: INTEL_JOBS.metricsPoll, pattern: '*/5 * * * *' },
  { queue: INTEL_QUEUE, name: INTEL_JOBS.profileSync, pattern: '0 1 * * *' },
  { queue: TRUST_QUEUE, name: INTEL_JOBS.trustNightly, pattern: '0 2 * * *' },
  { queue: HASHTAG_QUEUE, name: INTEL_JOBS.hashtagRefresh, pattern: '0 4 * * *' },
  { queue: INTEL_QUEUE, name: INTEL_JOBS.tokenRefresh, pattern: '0 3 * * *' },
  { queue: TRUST_QUEUE, name: INTEL_JOBS.tierBenchmarks, pattern: '30 0 1 * *' },
];

function isTrackPostJob(d: unknown): d is TrackPostJob {
  return (
    typeof d === 'object' &&
    d !== null &&
    typeof (d as Record<string, unknown>)['applicationId'] === 'string' &&
    typeof (d as Record<string, unknown>)['url'] === 'string'
  );
}

@Injectable()
export class IntelJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly config: IntelConfig,
    private readonly metrics: MetricsService,
    private readonly profiles: ProfileSyncService,
    private readonly social: SocialService,
    private readonly trust: TrustService,
    private readonly benchmarks: BenchmarksService,
    private readonly hashtags: HashtagService,
  ) {}

  onModuleInit(): void {
    this.registry.register(INTEL_QUEUE, INTEL_JOBS.trackPost, async (data) => {
      if (!isTrackPostJob(data)) throw new Error('track-post requires { applicationId, url }');
      return this.metrics.trackPost(data);
    });
    this.registry.register(INTEL_QUEUE, INTEL_JOBS.metricsPoll, async () => this.metrics.pollDue());
    this.registry.register(INTEL_QUEUE, INTEL_JOBS.tokenRefresh, async () => this.social.refreshExpiringTokens());
    this.registry.register(INTEL_QUEUE, INTEL_JOBS.profileSync, async (data) => {
      const id = (data as { socialAccountId?: unknown } | null)?.socialAccountId;
      return typeof id === 'string' ? this.profiles.syncAccount(id) : this.profiles.fanOutNightly();
    });
    this.registry.register(TRUST_QUEUE, INTEL_JOBS.trustNightly, async (data) => {
      const id = (data as { creatorId?: unknown } | null)?.creatorId;
      if (typeof id === 'string') {
        const r = await this.trust.computeForCreator(id);
        return { creatorId: id, score: r.score, band: r.band };
      }
      return this.trust.runNightly();
    });
    this.registry.register(TRUST_QUEUE, INTEL_JOBS.tierBenchmarks, async () => this.benchmarks.recompute());
    this.registry.register(HASHTAG_QUEUE, INTEL_JOBS.hashtagRefresh, async () => this.hashtags.refreshViews());

    for (const s of SCHEDULES) {
      this.registry.registerScheduler({ queue: s.queue, id: `intel-${s.name}`, name: s.name, pattern: s.pattern, tz: 'Asia/Kolkata' });
    }
  }
}
