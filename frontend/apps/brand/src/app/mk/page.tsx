'use client';

import { usePublicMediaKit } from '@velvet/api-client';
import { ErrorState, GlassCard, GradientShell, PageTransition, VelvetLoader, VelvetLogo, pillButtonClass } from '@velvet/ui';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageLoading } from '@/components/app-shell';
import { MediaKitView } from '@/features/creator-tools/media-kit-view';
import { useIdParam } from '@/lib/use-id-param';
import { routes } from '@/lib/routes';

function View() {
  const token = useIdParam('t');
  const q = usePublicMediaKit(token);
  if (!token || q.isError) {
    return (
      <GlassCard radius="xl" padding="lg">
        <ErrorState error={q.error ?? new Error('Media kit not found')} />
      </GlassCard>
    );
  }
  if (!q.data) return <VelvetLoader />;
  return (
    <div className="space-y-4">
      <MediaKitView data={q.data} />
      <GlassCard radius="xl" padding="lg" className="fade-up flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-title text-on-surface">Work with {q.data.creator.name}</p>
          <p className="text-caption text-on-surface-variant">Enquiries and bookings go through Velvet Pitch.</p>
        </div>
        <Link href={routes.creatorPublic(q.data.creator.handle)} className={pillButtonClass({ variant: 'accent', size: 'md' })}>
          View profile
        </Link>
      </GlassCard>
    </div>
  );
}

export default function PublicMediaKitPage() {
  return (
    <GradientShell>
      <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-5">
        <div className="mb-4 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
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
