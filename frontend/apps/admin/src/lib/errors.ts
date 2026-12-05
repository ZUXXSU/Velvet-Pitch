import { isApiError } from '@velvet/api-client';

const friendly: Record<string, string> = {
  INVALID_CREDENTIALS: 'That email and password don’t match.',
  MFA_INVALID: 'That code is incorrect. Check your authenticator and try again.',
  MFA_EXPIRED: 'Your verification session expired. Please sign in again.',
  OTP_INVALID: 'That code is incorrect. Please check and try again.',
  RATE_LIMITED: 'Too many attempts. Please wait a minute and try again.',
  FORBIDDEN: 'You don’t have permission to do that.',
  LAST_MFA_FACTOR: 'You can’t remove your last verification method. Add another one first.',
  STEP_UP_REQUIRED: 'Please verify it’s you to continue.',
  NETWORK_ERROR: 'You appear to be offline. Check your connection.',
  WRONG_ACCOUNT_TYPE: 'This account cannot sign in to the admin console.',
  SAME_ADMIN: 'A different admin must approve this action. Ask a colleague to review it.',
  NAME_RESERVED: 'That name is reserved by a master page.',
  APPEAL_EXISTS: 'An appeal has already been filed for this action.',
  ALREADY_BRANCH: 'This page is already a branch.',
  ALREADY_RESOLVED: 'Someone else already resolved this item.',
  PROVIDER_NOT_CONFIGURED: 'That provider has no credentials configured on the server.',
};

export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(e)) return friendly[e.code] ?? e.message ?? fallback;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export function isStepUpError(e: unknown): boolean {
  return isApiError(e) && e.status === 403 && e.code === 'STEP_UP_REQUIRED';
}

export function isInvalidCodeError(e: unknown): boolean {
  return isApiError(e) && e.status === 400;
}
