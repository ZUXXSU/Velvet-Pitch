'use client';

import { sessionApi, useSession } from '@velvet/api-client';
import { ErrorState, SkeletonList, toast } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AuthHeading } from '@/features/auth/auth-heading';
import { RoleChooser, autoDestination, destinations, type Destination } from '@/features/auth/role-chooser';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export default function SpacePage() {
  const router = useRouter();
  const qc = useQueryClient();
  const auth = useAuth();
  const session = useSession(auth.status === 'authenticated');
  const [busy, setBusy] = useState<string | null>(null);
  const auto = session.data ? autoDestination(session.data) : null;

  useEffect(() => {
    if (auth.status === 'anonymous') router.replace(routes.login);
  }, [auth.status, router]);

  useEffect(() => {
    if (auto) router.replace(auto);
  }, [auto, router]);

  const choose = async (d: Destination) => {
    setBusy(d.key);
    try {
      if (d.switchTo && d.brandId) {
        await sessionApi.switchBrand(d.brandId);
        qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'brand' });
        await auth.reload();
      }
      router.replace(d.to);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(null);
    }
  };

  return (
    <div>
      <AuthHeading title="Where to today?" subtitle="You have more than one space on Velvet Pitch. Pick one; you can switch any time." />
      {session.isError ? (
        <ErrorState error={session.error} onRetry={() => void session.refetch()} />
      ) : !session.data || auto ? (
        <SkeletonList rows={2} />
      ) : (
        <RoleChooser options={destinations(session.data)} busyKey={busy} onChoose={(d) => void choose(d)} />
      )}
    </div>
  );
}
