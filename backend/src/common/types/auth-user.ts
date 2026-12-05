import type { BrandRole, UserKind } from '@velvet/shared';

export interface AuthUser {
  userId: string;
  kind: UserKind;
  sessionId: string;
  creatorId?: string;
  brandId?: string;
  brandRole?: BrandRole;
  adminRoles: string[];
  permissions: string[];
  amr?: string[];
  authVia?: 'bearer' | 'cookie';
}

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  knd: UserKind;
  cid?: string;
  bid?: string;
  brl?: BrandRole;
  amr?: string[];
}
