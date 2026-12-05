import { Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../../common/errors.js';
import type { VelvetRequest } from '../../../common/types/request.js';
import type { EntitlementKey } from './commerce.constants.js';
import { EntitlementsService, allows } from './entitlements.service.js';

export const ENTITLEMENT_KEY = 'velvet:entitlement';

export type EntitlementMode =
  | { type: 'flag' }
  | { type: 'count'; current: 'pageCount' | 'teamSeats' }
  | { type: 'queryRangeDays'; param: string }
  | { type: 'bodyFormat' };

export interface EntitlementRequirement {
  key: EntitlementKey;
  mode: EntitlementMode;
}

export const RequiresEntitlement = (key: EntitlementKey, mode: EntitlementMode = { type: 'flag' }) => SetMetadata(ENTITLEMENT_KEY, { key, mode } satisfies EntitlementRequirement);

const RANGE_DAYS: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90, '12m': 365, all: 365 };

@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: EntitlementsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = this.reflector.getAllAndOverride<EntitlementRequirement | undefined>(ENTITLEMENT_KEY, [context.getHandler(), context.getClass()]);
    if (!req) return true;
    const http = context.switchToHttp().getRequest<VelvetRequest>();
    const user = http.user;
    if (!user || (user.kind !== 'creator' && user.kind !== 'brand_member')) return true;
    let key: EntitlementKey = req.key;
    let needed: number | boolean = true;
    if (req.mode.type === 'count') {
      const usage = await this.entitlements.usage({ subjectType: user.kind === 'brand_member' ? 'brand' : 'user', subjectId: user.kind === 'brand_member' ? user.brandId! : user.userId, audience: user.kind === 'brand_member' ? 'brand' : 'creator' });
      needed = usage[req.mode.current] + 1;
    }
    if (req.mode.type === 'queryRangeDays') {
      const raw = (http.query as Record<string, string | undefined>)[req.mode.param] ?? '30d';
      needed = RANGE_DAYS[raw] ?? 30;
      if (needed <= 30) return true;
    }
    if (req.mode.type === 'bodyFormat') {
      const format = (http.body as { format?: string } | undefined)?.format;
      if (format === 'csv' || format === 'xlsx') key = 'exportCsv';
      else if (format === 'pdf') key = 'exportPdf';
      else return true;
    }
    const { entitlements } = await this.entitlements.forUser(user);
    if (allows(entitlements[key], needed)) return true;
    const paywall = await this.entitlements.paywall(user, key, needed);
    throw new AppError('ENTITLEMENT_REQUIRED', `${paywall.label} needs a higher plan`, 402, paywall as unknown as Record<string, unknown>);
  }
}
