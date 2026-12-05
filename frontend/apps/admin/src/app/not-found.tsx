'use client';

import { EmptyState, GlassCard, GradientShell, VelvetLogo, pillButtonClass } from '@velvet/ui';
import Link from 'next/link';
import { routes } from '@/lib/routes';

export default function NotFound() {
  return (
    <GradientShell decorated className="flex flex-col items-center justify-center px-5 py-10">
      <Link href={routes.overview} className="mb-6" aria-label="Velvet Pitch Admin home">
        <VelvetLogo size={40} suffix="Admin" />
      </Link>
      <GlassCard radius="xl" padding="lg" className="w-full max-w-lg">
        <EmptyState
          image="errorGeneric"
          title="Page not found"
          description="This admin page has moved or doesn’t exist."
          action={
            <Link href={routes.overview} className={pillButtonClass({ size: 'md' })}>
              Back to overview
            </Link>
          }
        />
      </GlassCard>
    </GradientShell>
  );
}
