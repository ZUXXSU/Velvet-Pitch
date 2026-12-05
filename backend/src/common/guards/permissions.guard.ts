import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, PERMISSIONS_MODE_KEY } from '../decorators/permissions.decorator.js';
import { AppError } from '../errors.js';
import type { VelvetRequest } from '../types/request.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, targets);
    if (!required?.length) return true;
    const mode = this.reflector.getAllAndOverride<'all' | 'any' | undefined>(PERMISSIONS_MODE_KEY, targets) ?? 'all';
    const user = context.switchToHttp().getRequest<VelvetRequest>().user;
    if (!user) throw AppError.unauthenticated();
    const granted = new Set(user.permissions);
    const ok = mode === 'any' ? required.some((p) => granted.has(p)) : required.every((p) => granted.has(p));
    if (!ok) {
      throw AppError.forbidden('Missing permission', { required, mode });
    }
    return true;
  }
}
