import { Module } from '@nestjs/common';
import { IntelConfig } from './intel.config.js';
import { IntelJobsRegistrar } from './intel-jobs.registrar.js';
import { AdminHashtagController, CreatorHashtagController } from './hashtags/hashtag.controller.js';
import { HashtagService } from './hashtags/hashtag.service.js';
import { MetricsService } from './metrics/metrics.service.js';
import { ProfileSyncService } from './metrics/profile-sync.service.js';
import { AdminReportsController, BrandReportsController } from './reports/reports.controller.js';
import { ReportsService } from './reports/reports.service.js';
import { ApiUsageService } from './social/api-usage.service.js';
import { InstagramClient } from './social/instagram.client.js';
import { MetaWebhooksController } from './social/meta-webhooks.controller.js';
import { SocialController } from './social/social.controller.js';
import { SocialService } from './social/social.service.js';
import { TokenVaultService } from './social/token-vault.service.js';
import { YouTubeClient } from './social/youtube.client.js';
import { BenchmarksService } from './trust/benchmarks.service.js';
import { TrustAdminController } from './trust/trust-admin.controller.js';
import { TrustService } from './trust/trust.service.js';

@Module({
  controllers: [
    SocialController,
    MetaWebhooksController,
    TrustAdminController,
    CreatorHashtagController,
    AdminHashtagController,
    BrandReportsController,
    AdminReportsController,
  ],
  providers: [
    IntelConfig,
    ApiUsageService,
    InstagramClient,
    YouTubeClient,
    TokenVaultService,
    SocialService,
    MetricsService,
    ProfileSyncService,
    BenchmarksService,
    TrustService,
    HashtagService,
    ReportsService,
    IntelJobsRegistrar,
  ],
  exports: [TrustService, ReportsService, SocialService, MetricsService, HashtagService],
})
export class IntelModule {}
