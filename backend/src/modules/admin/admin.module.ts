import { Module } from '@nestjs/common';
import { PrivacyModule } from '../privacy/privacy.module.js';
import { AdminOverviewController, AdminOverviewService } from './overview/admin-overview.controller.js';
import { AdminCreatorsController } from './creators/admin-creators.controller.js';
import { AdminCreatorsService } from './creators/admin-creators.service.js';
import { AdminBrandsController } from './brands/admin-brands.controller.js';
import { AdminBrandsService } from './brands/admin-brands.service.js';
import { AdminCampaignsController } from './campaigns/admin-campaigns.controller.js';
import { AdminCampaignsService } from './campaigns/admin-campaigns.service.js';
import { AdminApplicationsController } from './applications/admin-applications.controller.js';
import { AdminApplicationsService } from './applications/admin-applications.service.js';
import { PayoutTriggerService } from './applications/payout-trigger.service.js';
import { AdminRbacController } from './rbac/admin-rbac.controller.js';
import { AdminRbacService } from './rbac/admin-rbac.service.js';
import { AdminAuditController } from './audit/admin-audit.controller.js';
import { AdminAuditService } from './audit/admin-audit.service.js';
import { AdminModerationController } from './moderation/admin-moderation.controller.js';
import { AdminModerationService } from './moderation/admin-moderation.service.js';

@Module({
  imports: [PrivacyModule],
  controllers: [
    AdminOverviewController,
    AdminCreatorsController,
    AdminBrandsController,
    AdminCampaignsController,
    AdminApplicationsController,
    AdminRbacController,
    AdminAuditController,
    AdminModerationController,
  ],
  providers: [
    AdminOverviewService,
    AdminCreatorsService,
    AdminBrandsService,
    AdminCampaignsService,
    AdminApplicationsService,
    PayoutTriggerService,
    AdminRbacService,
    AdminAuditService,
    AdminModerationService,
  ],
  exports: [AdminCreatorsService, AdminApplicationsService, AdminRbacService],
})
export class AdminModule {}
