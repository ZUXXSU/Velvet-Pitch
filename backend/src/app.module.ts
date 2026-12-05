import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module.js';
import { ConfigService } from './config/config.service.js';
import { loggerParams } from './common/logging/logger.config.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { KindsGuard } from './common/guards/kinds.guard.js';
import { PermissionsGuard } from './common/guards/permissions.guard.js';
import { StepUpGuard } from './common/guards/step-up.guard.js';
import { BrandScopeGuard } from './common/guards/brand-scope.guard.js';
import { RequestContextInterceptor } from './common/interceptors/request-context.interceptor.js';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor.js';
import { AuditInterceptor } from './common/interceptors/audit.interceptor.js';
import { ResponseSerializerInterceptor } from './common/interceptors/serializer.interceptor.js';
import { VelvetThrottlerGuard, throttlerOptions } from './infra/rate-limit/rate-limit.js';
import { RedisService } from './infra/redis/redis.service.js';
import { CoreModule } from './modules/core/core.module.js';
import { MarketplaceModule } from './modules/marketplace/marketplace.module.js';
import { MoneyModule } from './modules/money/money.module.js';
import { TrustSafetyModule } from './modules/trustsafety/trustsafety.module.js';
import { CommerceModule } from './modules/money/commerce/commerce.module.js';
import { IntelModule } from './modules/intel/intel.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { PrivacyModule } from './modules/privacy/privacy.module.js';
import { CreatorToolsModule } from './modules/creatortools/creatortools.module.js';
import { DiscoveryModule } from './modules/discovery/discovery.module.js';
import { BrandToolsModule } from './modules/brandtools/brandtools.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { NetworkModule } from './modules/network/network.module.js';
import { SocialModule } from './modules/social/social.module.js';
import { WorkflowModule } from './modules/workflow/workflow.module.js';
import { GrowthPushModule } from './modules/growthpush/growthpush.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({ imports: [], providers: [], inject: [ConfigService], useFactory: (config: ConfigService) => loggerParams(config) }),
    CoreModule,
    ThrottlerModule.forRootAsync({ inject: [RedisService], useFactory: (redis: RedisService) => throttlerOptions(redis) }),
    MarketplaceModule,
    MoneyModule,
    CommerceModule,
    IntelModule,
    AdminModule,
    PrivacyModule,
    CreatorToolsModule,
    NetworkModule,
    SocialModule,
    WorkflowModule,
    DiscoveryModule,
    TrustSafetyModule,
    PlatformModule,
    BrandToolsModule,
    GrowthPushModule,
  ],
  providers: [
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useClass: VelvetThrottlerGuard },
    { provide: APP_GUARD, useExisting: KindsGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
    { provide: APP_GUARD, useExisting: StepUpGuard },
    { provide: APP_GUARD, useExisting: BrandScopeGuard },
    { provide: APP_INTERCEPTOR, useClass: RequestContextInterceptor },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseSerializerInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
