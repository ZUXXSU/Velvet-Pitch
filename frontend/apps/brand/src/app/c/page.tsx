'use client';

import { GradientShell, PageTransition, VelvetLogo } from '@velvet/ui';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageLoading } from '@/components/app-shell';
import { PublicCreatorView } from '@/features/profile/public-creator-view';
import { useIdParam } from '@/lib/use-id-param';
import { routes } from '@/lib/routes';

function View() {
  const handle = useIdParam('handle');
  return <PublicCreatorView handle={handle} />;
}

export default function PublicCreatorPage() {
  return (
    <GradientShell>
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6">
        <div className="mb-4 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <Link href={routes.feed} className="text-label font-semibold text-accent-text">
            Opportunities
          </Link>
        </div>
        <main id="main">
          <PageTransition>
            <Suspense fallback={<PageLoading />}>
              <View />
            </Suspense>
          </PageTransition>
        </main>
      </div>
    </GradientShell>
  );
}
