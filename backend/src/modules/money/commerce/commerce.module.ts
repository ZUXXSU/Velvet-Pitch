import { Global, Module } from '@nestjs/common';
import { MoneyModule } from '../money.module.js';
import { AdminStoreService } from './admin-store.service.js';
import { BoostsService } from './boosts.service.js';
import { AI_BRIEF_PROVIDER, TemplateBriefProvider } from './ai-brief.provider.js';
import { CreditPacksService } from './credit-packs.service.js';
import { CatalogBootstrapService } from './catalog-bootstrap.service.js';
import { CommerceJobsRegistrar } from './commerce-jobs.registrar.js';
import { AdminStoreController, PremiumToolsController, PublicGrowthController, StoreController, StoreWebhooksController } from './commerce.controller.js';
import { EntitlementGuard } from './entitlement.guard.js';
import { EntitlementsService } from './entitlements.service.js';
import { GrowthService } from './growth.service.js';
import { IapService } from './iap.service.js';
import { InsightsService } from './insights.service.js';
import { LedgerService } from './ledger.service.js';
import { StoreService } from './store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Global()
@Module({
  imports: [MoneyModule],
  controllers: [StoreController, PremiumToolsController, PublicGrowthController, StoreWebhooksController, AdminStoreController],
  providers: [
    LedgerService,
    EntitlementsService,
    EntitlementGuard,
    StoreService,
    SubscriptionsService,
    BoostsService,
    GrowthService,
    IapService,
    InsightsService,
    AdminStoreService,
    CatalogBootstrapService,
    CreditPacksService,
    { provide: AI_BRIEF_PROVIDER, useClass: TemplateBriefProvider },
    CommerceJobsRegistrar,
  ],
  exports: [LedgerService, EntitlementsService, EntitlementGuard, BoostsService, GrowthService, StoreService],
})
export class CommerceModule {}
