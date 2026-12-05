import { Module } from '@nestjs/common';
import { PrivacyController } from './privacy.controller.js';
import { AdminPrivacyController } from './admin-privacy.controller.js';
import { PrivacyService } from './privacy.service.js';
import { ErasureService } from './erasure.service.js';
import { PrivacyMailerService } from './privacy-mailer.service.js';
import { RetentionService } from './retention.service.js';
import { IncidentsService } from './incidents.service.js';
import { AdultOrGuardianGuard } from './adult-or-guardian.guard.js';

@Module({
  controllers: [PrivacyController, AdminPrivacyController],
  providers: [PrivacyService, ErasureService, PrivacyMailerService, RetentionService, IncidentsService, AdultOrGuardianGuard],
  exports: [PrivacyService, ErasureService, AdultOrGuardianGuard],
})
export class PrivacyModule {}

export { PrivacyService } from './privacy.service.js';
export { AdultOrGuardianGuard, RequireAdultOrGuardian } from './adult-or-guardian.guard.js';
