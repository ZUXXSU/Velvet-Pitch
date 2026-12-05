import { Injectable, type ExecutionContext } from '@nestjs/common';
import { Throttle, ThrottlerGuard, type ThrottlerModuleOptions } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import type { RedisService } from '../redis/redis.service.js';

export function throttlerOptions(redis: RedisService): ThrottlerModuleOptions {
  return {
    throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
    storage: new ThrottlerStorageRedisService(redis.createConnection() as never),
    errorMessage: 'Too many requests',
  };
}

export const AuthThrottle = () => Throttle({ default: { limit: 10, ttl: 60_000 } });
export const OtpThrottle = () => Throttle({ default: { limit: 5, ttl: 600_000 } });
export const ExportThrottle = () => Throttle({ default: { limit: 10, ttl: 3_600_000 } });
export const WebhookThrottle = () => Throttle({ default: { limit: 600, ttl: 60_000 } });

@Injectable()
export class VelvetThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const userId = req.user?.userId as string | undefined;
    return userId ? `u:${userId}` : `ip:${String(req.ip ?? req.socket?.remoteAddress ?? 'unknown')}`;
  }

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ url?: string }>();
    return Boolean(req.url?.startsWith('/health'));
  }
}
