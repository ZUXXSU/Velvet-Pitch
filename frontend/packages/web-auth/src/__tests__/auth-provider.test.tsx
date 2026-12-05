import { configureApiClient } from '@velvet/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../auth-provider';

const me = { id: 'u1', kind: 'brand_user', email: 'b@x.co', permissions: ['campaigns.read'] };

function wrap(allowedKinds?: Array<'brand_user' | 'creator' | 'staff'>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function W({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <AuthProvider allowedKinds={allowedKinds as never}>{children}</AuthProvider>
      </QueryClientProvider>
    );
  };
}

function respond(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  window.sessionStorage.clear();
  configureApiClient({ baseUrl: '/v1', onUnauthorized: undefined });
});

afterEach(() => vi.unstubAllGlobals());

describe('useAuth', () => {
  it('throws outside of a provider', () => {
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
  });

  it('is anonymous when /me returns 401 and refresh fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(401, {})));
    const { result } = renderHook(() => useAuth(), { wrapper: wrap() });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.user).toBeNull();
    expect(result.current.hasPermission('campaigns.read')).toBe(false);
  });

  it('is authenticated with permission checks when /me succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(200, me)));
    const { result } = renderHook(() => useAuth(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.user?.id).toBe('u1');
    expect(result.current.hasPermission('campaigns.read')).toBe(true);
    expect(result.current.hasPermission('payouts.write')).toBe(false);
  });

  it('verifyMfa without a pending token rejects with MFA_EXPIRED', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(401, {})));
    const { result } = renderHook(() => useAuth(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await expect(result.current.verifyMfa('123456')).rejects.toMatchObject({ code: 'MFA_EXPIRED' });
  });

  it('verifyOtp without a pending otp rejects with OTP_EXPIRED', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(401, {})));
    const { result } = renderHook(() => useAuth(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await expect(result.current.verifyOtp('123456')).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
  });
});
