import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../../infra/redis/redis.service.js';
import { STEP_UP_KEY } from '../decorators/step-up.decorator.js';
import { AppError } from '../errors.js';
import type { VelvetRequest } from '../types/request.js';

export const stepUpKey = (redis: RedisService, sessionId: string) => redis.key('stepup', sessionId);

@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const maxAgeSec = this.reflector.getAllAndOverride<number | undefined>(STEP_UP_KEY, [context.getHandler(), context.getClass()]);
    if (maxAgeSec === undefined) return true;
    const user = context.switchToHttp().getRequest<VelvetRequest>().user;
    if (!user) throw AppError.unauthenticated();
    const at = await this.redis.client.get(stepUpKey(this.redis, user.sessionId));
    const ageSec = at ? (Date.now() - Number(at)) / 1000 : Number.POSITIVE_INFINITY;
    if (ageSec > maxAgeSec) {
      throw new AppError('STEP_UP_REQUIRED', 'Re-verify with your passkey or authenticator to continue', 403, { maxAgeSec });
    }
    return true;
  }
}
