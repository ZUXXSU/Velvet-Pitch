import { isApiError } from '@velvet/api-client';

const friendly: Record<string, string> = {
  INVALID_CREDENTIALS: 'That email and password don’t match.',
  OTP_INVALID: 'That code is incorrect. Please check and try again.',
  OTP_EXPIRED: 'That code has expired. Request a new one.',
  RATE_LIMITED: 'Too many attempts. Please wait a minute and try again.',
  FORBIDDEN: 'You don’t have permission to do that. Ask your workspace owner.',
  NETWORK_ERROR: 'You appear to be offline. Check your connection.',
  GSTIN_INVALID: 'That GSTIN doesn’t look right.',
  EMAIL_TAKEN: 'An account with this email already exists.',
  INVITE_INVALID: 'This invite link is invalid or has expired.',
};

export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(e)) return friendly[e.code] ?? e.message ?? fallback;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}
