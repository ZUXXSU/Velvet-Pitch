import { Module } from '@nestjs/common';
import { MarketplaceModule } from '../marketplace/marketplace.module.js';
import { BrandMatchController, MatchController, RateCardController, SavedSearchesController, ShowcaseController, TrustSummaryController } from './discovery.controller.js';
import { DiscoveryJobsRegistrar } from './discovery-jobs.registrar.js';
import { MatchService } from './match.service.js';
import { RateCardService } from './rate-card.service.js';
import { SavedSearchesService } from './saved-searches.service.js';
import { ShowcaseService } from './showcase.service.js';
import { TrustSummaryService } from './trust-summary.service.js';

@Module({
  imports: [MarketplaceModule],
  controllers: [MatchController, BrandMatchController, SavedSearchesController, RateCardController, TrustSummaryController, ShowcaseController],
  providers: [MatchService, RateCardService, SavedSearchesService, ShowcaseService, TrustSummaryService, DiscoveryJobsRegistrar],
  exports: [MatchService, TrustSummaryService],
})
export class DiscoveryModule {}
