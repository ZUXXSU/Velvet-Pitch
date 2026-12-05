import type { ApplicationStatus } from '@velvet/shared';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { BRAND_READ_ROLES } from '../marketplace/marketplace.constants.js';
import { requireBrand, requireCreator } from '../marketplace/access.js';

export type Side = 'brand' | 'creator';

export interface SideActor {
  side: Side;
  userId: string;
  brandId?: string;
  creatorId?: string;
}

export const CONVERSATION_STATUSES: readonly ApplicationStatus[] = ['shortlisted', 'content_submitted', 'live', 'completed'];
export const UNMASKED_STATUSES: readonly ApplicationStatus[] = ['content_submitted', 'live', 'completed'];
export const CLOSED_STATUSES: readonly ApplicationStatus[] = ['rejected', 'withdrawn'];
export const TYPING_TTL_MS = 6000;
export const ATTACHMENT_URL_TTL_SEC = 900;

export function sideOf(user: AuthUser): SideActor {
  if (user.kind === 'creator') return { side: 'creator', userId: user.userId, creatorId: requireCreator(user) };
  if (user.kind === 'brand_member') return { side: 'brand', userId: user.userId, brandId: requireBrand(user, BRAND_READ_ROLES).brandId };
  throw AppError.forbidden('Creators and brands only');
}

export function applicationScope(actor: SideActor) {
  return actor.side === 'creator' ? { creatorId: actor.creatorId! } : { campaign: { brandId: actor.brandId!, deletedAt: null } };
}

export function isUnmasked(status: ApplicationStatus, hiredAt: Date | null | undefined): boolean {
  return UNMASKED_STATUSES.includes(status) || Boolean(hiredAt);
}
