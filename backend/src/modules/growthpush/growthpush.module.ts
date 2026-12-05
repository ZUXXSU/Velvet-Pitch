import { Module } from '@nestjs/common';
import { FestiveService } from './festive.service.js';
import { GrowthPushJobsRegistrar } from './growthpush-jobs.registrar.js';
import { AdminGrowthPushController, PushController, SeasonalController, SponsoredController } from './growthpush.controller.js';
import { PushCenterService } from './push-center.service.js';
import { ApnsProvider, FcmProvider, LogProvider, WebPushProvider } from './push.providers.js';
import { ReferralBoardService } from './referral-board.service.js';
import { SponsoredService } from './sponsored.service.js';

@Module({
  controllers: [PushController, SponsoredController, SeasonalController, AdminGrowthPushController],
  providers: [ApnsProvider, FcmProvider, WebPushProvider, LogProvider, PushCenterService, SponsoredService, FestiveService, ReferralBoardService, GrowthPushJobsRegistrar],
  exports: [PushCenterService],
})
export class GrowthPushModule {}
