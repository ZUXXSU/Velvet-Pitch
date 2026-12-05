import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';

export type SubjectType = 'user' | 'brand';

export interface Subject {
  subjectType: SubjectType;
  subjectId: string;
  audience: 'creator' | 'brand';
}

export function subjectOf(user: AuthUser): Subject {
  if (user.kind === 'brand_member') {
    if (!user.brandId) throw AppError.forbidden('Select a brand workspace first');
    return { subjectType: 'brand', subjectId: user.brandId, audience: 'brand' };
  }
  if (user.kind === 'creator') return { subjectType: 'user', subjectId: user.userId, audience: 'creator' };
  throw AppError.forbidden('Store access is for creators and brands');
}
