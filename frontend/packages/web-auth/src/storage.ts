import type { OtpSent } from '@velvet/api-client';

const OTP_KEY = 'velvet.auth.otp';
const MFA_KEY = 'velvet.auth.mfa';

export interface PendingOtp extends OtpSent {
  identifier: string;
  purpose: 'login' | 'signup';
  sentAt: number;
}

function read<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

export const pendingOtp = {
  get: () => read<PendingOtp>(OTP_KEY),
  set: (v: PendingOtp | null) => write(OTP_KEY, v),
};

export const pendingMfa = {
  get: () => read<{ mfaToken: string; at: number }>(MFA_KEY),
  set: (mfaToken: string | null) => write(MFA_KEY, mfaToken ? { mfaToken, at: Date.now() } : null),
};

export function safeNext(next: string | null | undefined, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
