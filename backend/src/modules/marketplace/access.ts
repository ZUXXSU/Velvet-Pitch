import type { BrandRole } from '@velvet/shared';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';

export interface BrandActor {
  brandId: string;
  userId: string;
  role: BrandRole;
}

export function requireBrand(user: AuthUser, roles?: readonly BrandRole[]): BrandActor {
  if (user.kind !== 'brand_member' || !user.brandId || !user.brandRole) {
    throw AppError.forbidden('Brand workspace access only');
  }
  if (roles && !roles.includes(user.brandRole)) {
    throw new AppError('BRAND_ROLE_FORBIDDEN', 'Your brand role does not allow this action', 403, {
      role: user.brandRole,
      allowed: roles,
    });
  }
  return { brandId: user.brandId, userId: user.userId, role: user.brandRole };
}

export function requireCreator(user: AuthUser): string {
  if (user.kind !== 'creator' || !user.creatorId) throw AppError.forbidden('Creator access only');
  return user.creatorId;
}
