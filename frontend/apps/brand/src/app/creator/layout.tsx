'use client';

import { RequireAuth } from '@velvet/web-auth';
import { Suspense, type ReactNode } from 'react';
import { PageLoading } from '@/components/app-shell';
import { CreatorShell } from '@/components/creator/creator-shell';
import { KindGate } from '@/components/kind-gate';
import { routes } from '@/lib/routes';

export default function CreatorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RequireAuth loginPath={routes.login} fallback={<PageLoading />}>
        <KindGate kind="creator" redirect={routes.dashboard} fallback={<PageLoading />}>
          <CreatorShell>
            <Suspense fallback={<PageLoading />}>{children}</Suspense>
          </CreatorShell>
        </KindGate>
      </RequireAuth>
    </Suspense>
  );
}
