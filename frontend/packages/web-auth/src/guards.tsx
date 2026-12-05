'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from './auth-provider';
import { safeNext } from './storage';

export interface RequireAuthProps {
  children: ReactNode;
  fallback?: ReactNode;
  loginPath?: string;
  permission?: string;
  forbidden?: ReactNode;
}

export function RequireAuth({ children, fallback = null, loginPath = '/login/', permission, forbidden = null }: RequireAuthProps) {
  const { status, hasPermission } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    if (status === 'anonymous') {
      const qs = search?.toString();
      const next = `${pathname ?? '/'}${qs ? `?${qs}` : ''}`;
      router.replace(`${loginPath}?next=${encodeURIComponent(next)}`);
    }
  }, [status, pathname, search, router, loginPath]);

  if (status !== 'authenticated') return <>{fallback}</>;
  if (permission && !hasPermission(permission)) return <>{forbidden}</>;
  return <>{children}</>;
}

export interface RedirectIfAuthenticatedProps {
  children: ReactNode;
  to: string;
  fallback?: ReactNode;
}

export function RedirectIfAuthenticated({ children, to, fallback = null }: RedirectIfAuthenticatedProps) {
  const { status } = useAuth();
  const router = useRouter();
  const search = useSearchParams();

  useEffect(() => {
    if (status === 'authenticated') router.replace(safeNext(search?.get('next'), to));
  }, [status, router, search, to]);

  if (status === 'loading' || status === 'authenticated') return <>{fallback}</>;
  return <>{children}</>;
}
