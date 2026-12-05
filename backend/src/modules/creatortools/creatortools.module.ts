import { Module } from '@nestjs/common';
import { MoneyModule } from '../money/money.module.js';
import { BioService } from './bio.service.js';
import { CalendarService } from './calendar.service.js';
import { CreatorToolsController, CreatorToolsSharedController } from './creatortools.controller.js';
import { CreatorToolsJobsRegistrar } from './creatortools-jobs.registrar.js';
import { EarningsService } from './earnings.service.js';
import { FlairService } from './flair.service.js';
import { MediaKitService } from './media-kit.service.js';
import { ToolSettingsService } from './settings.service.js';

@Module({
  imports: [MoneyModule],
  controllers: [CreatorToolsController, CreatorToolsSharedController],
  providers: [ToolSettingsService, FlairService, MediaKitService, CalendarService, EarningsService, BioService, CreatorToolsJobsRegistrar],
  exports: [FlairService],
})
export class CreatorToolsModule {}
