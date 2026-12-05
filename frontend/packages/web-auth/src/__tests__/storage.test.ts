import { beforeEach, describe, expect, it } from 'vitest';
import { pendingMfa, pendingOtp, safeNext, type PendingOtp } from '../storage';

beforeEach(() => window.sessionStorage.clear());

describe('safeNext', () => {
  it('accepts same-origin absolute paths', () => {
    expect(safeNext('/campaigns/?a=1', '/dashboard/')).toBe('/campaigns/?a=1');
  });

  it.each([null, undefined, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', 'dashboard'])(
    'falls back for %s',
    (v) => {
      expect(safeNext(v as string | null | undefined, '/dashboard/')).toBe('/dashboard/');
    },
  );
});

describe('pendingOtp', () => {
  const otp: PendingOtp = { otpId: 'o1', identifier: 'a@b.co', purpose: 'login', sentAt: 1 } as PendingOtp;

  it('round-trips through sessionStorage and clears on null', () => {
    expect(pendingOtp.get()).toBeNull();
    pendingOtp.set(otp);
    expect(pendingOtp.get()).toEqual(otp);
    pendingOtp.set(null);
    expect(pendingOtp.get()).toBeNull();
  });

  it('returns null for corrupt storage values', () => {
    window.sessionStorage.setItem('velvet.auth.otp', '{not json');
    expect(pendingOtp.get()).toBeNull();
  });
});

describe('pendingMfa', () => {
  it('stores the token with a timestamp and clears on null', () => {
    pendingMfa.set('tok');
    const v = pendingMfa.get();
    expect(v?.mfaToken).toBe('tok');
    expect(typeof v?.at).toBe('number');
    pendingMfa.set(null);
    expect(pendingMfa.get()).toBeNull();
  });
});
