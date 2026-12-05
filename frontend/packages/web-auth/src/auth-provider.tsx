'use client';

import {
  ApiError,
  authApi,
  configureApiClient,
  qk,
  type AuthTokens,
  type LoginResult,
  type Me,
  type OtpChannel,
  type UserKind,
} from '@velvet/api-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { pendingMfa, pendingOtp, type PendingOtp } from './storage';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export type SignInOutcome = { status: 'signed_in'; user: Me; isNewUser: boolean } | { status: 'mfa_required'; mfaToken: string };

export interface AuthContextValue {
  user: Me | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<SignInOutcome>;
  loginWithGoogle: (idToken: string) => Promise<SignInOutcome>;
  verifyMfa: (code: string, mfaToken?: string) => Promise<SignInOutcome>;
  sendOtp: (args: { channel: OtpChannel; identifier: string; purpose: 'login' | 'signup' }) => Promise<PendingOtp>;
  verifyOtp: (code: string, otpId?: string) => Promise<SignInOutcome>;
  signupBrand: (body: { companyName: string; gstin: string; workEmail: string; phone: string; password: string }) => Promise<PendingOtp>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  hasPermission: (key: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  allowedKinds?: UserKind[];
  onSessionExpired?: () => void;
  loginPath?: string;
  publicPaths?: readonly string[];
}

export function AuthProvider({ children, allowedKinds, onSessionExpired, loginPath = '/login/', publicPaths }: AuthProviderProps) {
  const qc = useQueryClient();
  const expiredRef = useRef(onSessionExpired);
  useEffect(() => {
    expiredRef.current = onSessionExpired;
  }, [onSessionExpired]);

  useEffect(() => {
    configureApiClient({
      onUnauthorized: () => {
        qc.setQueryData(qk.me, null);
        const here = typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') || '/' : '/';
        if (publicPaths?.some((p) => (p === '/' ? here === '/' : here === p || here.startsWith(`${p}/`)))) return;
        if (expiredRef.current) {
          expiredRef.current();
        } else if (typeof window !== 'undefined' && !window.location.pathname.startsWith(loginPath.replace(/\/$/, ''))) {
          const next = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`${loginPath}?next=${encodeURIComponent(next)}&reason=expired`);
        }
      },
    });
  }, [qc, loginPath, publicPaths]);

  const meQuery = useQuery<Me | null>({
    queryKey: qk.me,
    queryFn: async ({ signal }) => {
      try {
        return await authApi.me(signal);
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: (count, e) => !(e instanceof ApiError && e.status < 500) && count < 2,
  });

  const user = meQuery.data ?? null;
  const status: AuthStatus = meQuery.isPending ? 'loading' : user ? 'authenticated' : 'anonymous';

  const assertKind = useCallback(
    async (u: Me) => {
      if (allowedKinds && !allowedKinds.includes(u.kind)) {
        await authApi.logout();
        qc.setQueryData(qk.me, null);
        throw new ApiError(
          403,
          'WRONG_ACCOUNT_TYPE',
          u.kind === 'creator'
            ? 'This is a creator account. Please use the Velvet Pitch mobile app.'
            : 'This account cannot sign in here.',
        );
      }
    },
    [allowedKinds, qc],
  );

  const complete = useCallback(
    async (r: AuthTokens): Promise<SignInOutcome> => {
      await assertKind(r.user);
      pendingOtp.set(null);
      pendingMfa.set(null);
      qc.setQueryData(qk.me, r.user);
      return { status: 'signed_in', user: r.user, isNewUser: r.isNewUser };
    },
    [assertKind, qc],
  );

  const handleLogin = useCallback(
    async (r: LoginResult): Promise<SignInOutcome> => {
      if ('mfaRequired' in r && r.mfaRequired) {
        pendingMfa.set(r.mfaToken);
        return { status: 'mfa_required', mfaToken: r.mfaToken };
      }
      return complete(r as AuthTokens);
    },
    [complete],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      login: async (email, password) => handleLogin(await authApi.login({ email, password })),
      loginWithGoogle: async (idToken) => handleLogin(await authApi.google({ idToken })),
      verifyMfa: async (code, mfaToken) => {
        const token = mfaToken ?? pendingMfa.get()?.mfaToken;
        if (!token) throw new ApiError(400, 'MFA_EXPIRED', 'Your verification session expired. Please sign in again.');
        return complete(await authApi.verifyMfa({ mfaToken: token, code }));
      },
      sendOtp: async ({ channel, identifier, purpose }) => {
        const sent = await authApi.sendOtp({ channel, identifier, purpose });
        const p: PendingOtp = { ...sent, identifier, purpose, sentAt: Date.now() };
        pendingOtp.set(p);
        return p;
      },
      verifyOtp: async (code, otpId) => {
        const id = otpId ?? pendingOtp.get()?.otpId;
        if (!id) throw new ApiError(400, 'OTP_EXPIRED', 'Your code expired. Please request a new one.');
        return complete(await authApi.verifyOtp({ otpId: id, code }));
      },
      signupBrand: async (body) => {
        const sent = await authApi.brandSignup(body);
        const p: PendingOtp = { ...sent, identifier: body.workEmail, purpose: 'signup', sentAt: Date.now() };
        pendingOtp.set(p);
        return p;
      },
      logout: async () => {
        await authApi.logout();
        pendingOtp.set(null);
        pendingMfa.set(null);
        qc.setQueryData(qk.me, null);
        qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      },
      reload: async () => {
        await qc.invalidateQueries({ queryKey: qk.me });
      },
      hasPermission: (key) => !!user && (user.permissions.includes(key) || user.permissions.includes('*')),
    }),
    [user, status, handleLogin, complete, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
