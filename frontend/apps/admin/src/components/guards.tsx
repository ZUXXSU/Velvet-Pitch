'use client';

import { EmptyState, GlassCard, VelvetLoader } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import type { ReactNode } from 'react';

export function PageLoading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center" aria-busy>
      <VelvetLoader size={72} />
    </div>
  );
}

export function Forbidden({ permission }: { permission?: string }) {
  return (
    <GlassCard radius="xl" padding="lg" className="mx-auto max-w-xl">
      <EmptyState
        image="errorGeneric"
        title="You don’t have access to this page"
        description={
          permission ? `This area requires the “${permission}” permission. Ask a super admin to update your role.` : 'Ask a super admin to update your role.'
        }
      />
    </GlassCard>
  );
}

export function RequirePermission({ permission, anyOf, children }: { permission?: string; anyOf?: string[]; children: ReactNode }) {
  const { hasPermission, status } = useAuth();
  if (status !== 'authenticated') return <PageLoading />;
  const ok = (!permission || hasPermission(permission)) && (!anyOf || anyOf.some((p) => hasPermission(p)));
  if (!ok) return <Forbidden permission={permission ?? anyOf?.join(' or ')} />;
  return <>{children}</>;
}

export function Can({ permission, children, fallback = null }: { permission: string; children: ReactNode; fallback?: ReactNode }) {
  const { hasPermission } = useAuth();
  return <>{hasPermission(permission) ? children : fallback}</>;
}

export function useCan() {
  const { hasPermission } = useAuth();
  return hasPermission;
}
