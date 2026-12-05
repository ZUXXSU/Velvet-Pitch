import { Module } from '@nestjs/common';
import { MoneyModule } from '../money/money.module.js';
import { AudienceQualityService } from './audience-quality.service.js';
import { BrandVerificationService } from './brand-verification.service.js';
import { EscrowService } from './escrow.service.js';
import { AdminTrustSafetyController, BrandTrustSafetyController, CampaignProtectionController, CreatorTrustSafetyController } from './trustsafety.controller.js';
import { TrustSafetyJobsRegistrar } from './trustsafety-jobs.registrar.js';

@Module({
  imports: [MoneyModule],
  controllers: [BrandTrustSafetyController, CreatorTrustSafetyController, CampaignProtectionController, AdminTrustSafetyController],
  providers: [AudienceQualityService, EscrowService, BrandVerificationService, TrustSafetyJobsRegistrar],
  exports: [AudienceQualityService, EscrowService],
})
export class TrustSafetyModule {}
