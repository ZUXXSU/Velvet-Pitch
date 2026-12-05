'use client';

import { RequireAuth } from '@velvet/web-auth';
import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { PageLoading } from '@/components/guards';
import { routes } from '@/lib/routes';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RequireAuth loginPath={routes.login} fallback={<PageLoading />}>
        <AppShell>
          <Suspense fallback={<PageLoading />}>{children}</Suspense>
        </AppShell>
      </RequireAuth>
    </Suspense>
  );
}
