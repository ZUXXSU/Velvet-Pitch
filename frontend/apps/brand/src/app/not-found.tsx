'use client';

import { EmptyState, GlassCard, GradientShell, VelvetLogo, pillButtonClass } from '@velvet/ui';
import Link from 'next/link';

export default function NotFound() {
  return (
    <GradientShell decorated className="flex flex-col items-center justify-center px-5 py-10">
      <Link href="/" className="mb-6" aria-label="Velvet Pitch home">
        <VelvetLogo size={40} />
      </Link>
      <GlassCard radius="xl" padding="lg" className="w-full max-w-lg">
        <EmptyState
          image="errorGeneric"
          title="Page not found"
          description="The page you’re looking for has moved or doesn’t exist."
          action={
            <Link href="/" className={pillButtonClass({ size: 'md' })}>
              Back to home
            </Link>
          }
        />
      </GlassCard>
    </GradientShell>
  );
}
