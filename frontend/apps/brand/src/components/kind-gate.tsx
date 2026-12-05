'use client';

import type { UserKind } from '@velvet/api-client';
import { useAuth } from '@velvet/web-auth';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

export function KindGate({ kind, redirect, fallback = null, children }: { kind: UserKind; redirect: string; fallback?: ReactNode; children: ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();
  const wrong = !!user && user.kind !== kind;
  useEffect(() => {
    if (wrong) router.replace(redirect);
  }, [wrong, redirect, router]);
  return wrong ? fallback : children;
}
