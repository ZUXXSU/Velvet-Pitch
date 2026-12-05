'use client';

import { GradientShell, PageHeader, PageTransition, VelvetLogo } from '@velvet/ui';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageLoading } from '@/components/app-shell';
import { TrendingView } from '@/features/network/trending-view';
import { useIdParam } from '@/lib/use-id-param';
import { routes } from '@/lib/routes';

function View() {
  const city = useIdParam('city');
  return <TrendingView city={city} />;
}

export default function TrendingPage() {
  return (
    <GradientShell>
      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-5">
        <div className="mb-4 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <Link href={routes.feed} className="text-label font-semibold text-accent-text">
            Opportunities
          </Link>
        </div>
        <main id="main" className="space-y-5">
          <PageHeader align="start" title="Trending" subtitle="This week's rising brands, creators and hashtags." />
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
