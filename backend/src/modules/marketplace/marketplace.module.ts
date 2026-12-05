import { Module } from '@nestjs/common';
import { IntelModule } from '../intel/intel.module.js';
import { BrandApplicationsController, CreatorApplicationsController } from './applications/applications.controller.js';
import { ApplicationsService } from './applications/applications.service.js';
import { BrandController, BrandInvitesController } from './brands/brand.controller.js';
import { BrandsService } from './brands/brands.service.js';
import { BrandCampaignRequestsController, BrandCampaignsController, CampaignsController } from './campaigns/campaigns.controller.js';
import { CampaignsService } from './campaigns/campaigns.service.js';
import { CreatorController, PortfolioTemplatesController } from './creators/creator.controller.js';
import { CreatorsService } from './creators/creators.service.js';
import { CreditsService } from './credits/credits.service.js';
import { MediaService } from './media.service.js';
import { ModerationService } from './moderation/moderation.service.js';
import { MarketplaceNotifier } from './notifier.service.js';
import { AnalyticsService } from './pages/analytics.service.js';
import { BrandPagesController, CreatorAnalyticsController, CreatorFollowingController, FeedController, PagesController, SearchController } from './pages/pages.controller.js';
import { PagesService } from './pages/pages.service.js';
import { AdminTrustController, BrandTrustController, CreatorTrustController, PageHierarchyController, ReportsController, ReviewsController } from './trust/trust.controller.js';
import { EnforcementService } from './trust/enforcement.service.js';
import { HierarchyService } from './trust/hierarchy.service.js';
import { ReportsService } from './trust/reports.service.js';
import { ReviewsService } from './trust/reviews.service.js';
import { TrustJobsRegistrar } from './trust/trust-jobs.registrar.js';
import { VerificationService } from './trust/verification.service.js';
import { PortfolioService } from './portfolio/portfolio.service.js';
import { PublicCreatorsController, ShareController } from './public/public.controller.js';
import { PublicService } from './public/public.service.js';
import { TeamService } from './team/team.service.js';

@Module({
  imports: [IntelModule],
  controllers: [
    PublicCreatorsController,
    ShareController,
    CreatorController,
    PortfolioTemplatesController,
    CampaignsController,
    CreatorApplicationsController,
    BrandCampaignsController,
    BrandCampaignRequestsController,
    BrandApplicationsController,
    BrandController,
    BrandInvitesController,
    PageHierarchyController,
    FeedController,
    SearchController,
    PagesController,
    CreatorFollowingController,
    CreatorAnalyticsController,
    BrandPagesController,
    BrandTrustController,
    CreatorTrustController,
    ReviewsController,
    ReportsController,
    AdminTrustController,
  ],
  providers: [
    PublicService,
    MediaService,
    MarketplaceNotifier,
    ModerationService,
    CreditsService,
    PortfolioService,
    CreatorsService,
    BrandsService,
    TeamService,
    CampaignsService,
    ApplicationsService,
    PagesService,
    AnalyticsService,
    HierarchyService,
    EnforcementService,
    ReportsService,
    ReviewsService,
    VerificationService,
    TrustJobsRegistrar,
  ],
  exports: [
    CreatorsService,
    ReportsService,
    BrandsService,
    CampaignsService,
    ApplicationsService,
    CreditsService,
    ModerationService,
    PortfolioService,
    TeamService,
    MediaService,
    MarketplaceNotifier,
    PagesService,
  ],
})
export class MarketplaceModule {}
