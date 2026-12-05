import { applyDecorators, Injectable, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { VelvetRequest } from '../../common/types/request.js';
import { AppError } from '../../common/errors.js';
import { PrivacyService } from './privacy.service.js';

@Injectable()
export class AdultOrGuardianGuard implements CanActivate {
  constructor(private readonly privacy: PrivacyService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<VelvetRequest>();
    const user = req.user;
    if (!user) throw new AppError('UNAUTHENTICATED', 'Authentication required', 401);
    if (user.kind !== 'creator') return true;
    if (await this.privacy.isMinorBlocked(user.userId)) {
      throw new AppError(
        'MINOR_GUARDIAN_REQUIRED',
        'You are under 18. A parent or guardian must verify consent before you can apply to campaigns or receive payouts.',
        403,
        { guardianUrl: '/settings/privacy/guardian/' },
      );
    }
    return true;
  }
}

export const RequireAdultOrGuardian = (): MethodDecorator & ClassDecorator => applyDecorators(UseGuards(AdultOrGuardianGuard));
