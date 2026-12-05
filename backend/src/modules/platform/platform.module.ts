import { Module } from '@nestjs/common';
import { PlatformController, WellKnownController } from './platform.controller.js';
import { AdminSiteInfoController, PublicSiteInfoController } from './site-info.controller.js';
import { SiteInfoService } from './site-info.service.js';
import { TelemetryService } from './telemetry.service.js';

@Module({
  controllers: [WellKnownController, PlatformController, PublicSiteInfoController, AdminSiteInfoController],
  providers: [TelemetryService, SiteInfoService],
})
export class PlatformModule {}
