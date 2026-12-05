'use client';

import { RequireAuth } from '@velvet/web-auth';
import { Suspense, type ReactNode } from 'react';
import { AppShell, PageLoading } from '@/components/app-shell';
import { KindGate } from '@/components/kind-gate';
import { routes } from '@/lib/routes';

export default function BrandLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RequireAuth loginPath={routes.login} fallback={<PageLoading />}>
        <KindGate kind="brand_member" redirect={routes.creator.home} fallback={<PageLoading />}>
          <AppShell>
            <Suspense fallback={<PageLoading />}>{children}</Suspense>
          </AppShell>
        </KindGate>
      </RequireAuth>
    </Suspense>
  );
}
