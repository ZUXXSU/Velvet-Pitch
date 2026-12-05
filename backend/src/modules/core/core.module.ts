import { Global, Module } from '@nestjs/common';
import { CloudModule } from '../../infra/cloud/cloud.module.js';
import { ConfigModule } from '../../config/config.module.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { BrandPrismaService } from '../../infra/prisma/brand-prisma.service.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { QueueService } from '../../infra/queue/queue.service.js';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { PushService } from '../../infra/push/push.service.js';
import { AbilityFactory } from '../../common/casl/ability.factory.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { KindsGuard } from '../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { StepUpGuard } from '../../common/guards/step-up.guard.js';
import { BrandScopeGuard } from '../../common/guards/brand-scope.guard.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { PiiAccessLogger } from '../../common/pii/pii-access.logger.js';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { PasswordService } from './auth/password.service.js';
import { GoogleIdVerifier } from './auth/google-id.verifier.js';
import { MfaService } from './auth/mfa.service.js';
import { OtpService } from './auth/otp.service.js';
import { SessionService } from './auth/session.service.js';
import { TokenService } from './auth/token.service.js';
import { CoreJobs } from './core.jobs.js';
import { HealthController } from './health/health.controller.js';
import { JobsController } from './jobs/jobs.controller.js';
import { JobsService } from './jobs/jobs.service.js';
import { LookupsController } from './lookups/lookups.controller.js';
import { LookupsService } from './lookups/lookups.service.js';
import { MeController } from './me/me.controller.js';
import { MeService } from './me/me.service.js';
import { NotificationProcessors } from './notifications/notification.processors.js';
import { NotificationService } from './notifications/notification.service.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { UploadsController } from './uploads/uploads.controller.js';
import { UploadsService } from './uploads/uploads.service.js';

const EXPORTED = [
  PrismaService,
  BrandPrismaService,
  CryptoService,
  RedisService,
  CacheService,
  QueueService,
  JobRegistry,
  PushService,
  AbilityFactory,
  AuditService,
  PiiAccessLogger,
  IdempotencyService,
  NotificationService,
  JobsService,
  UploadsService,
  LookupsService,
  MeService,
  TokenService,
  SessionService,
  MfaService,
  PasswordService,
  JwtAuthGuard,
  KindsGuard,
  PermissionsGuard,
  StepUpGuard,
  BrandScopeGuard,
];

@Global()
@Module({
  imports: [ConfigModule, CloudModule],
  controllers: [AuthController, MeController, LookupsController, UploadsController, JobsController, NotificationsController, HealthController],
  providers: [...EXPORTED, OtpService, GoogleIdVerifier, AuthService, NotificationProcessors, CoreJobs],
  exports: [ConfigModule, CloudModule, ...EXPORTED],
})
export class CoreModule {}
