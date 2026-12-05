'use client';

import { GlassCard, VelvetLogo, VelvetVideo, ThemeToggle, themedVideo } from '@velvet/ui';
import { Lock } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { PageLoading } from '@/components/guards';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === 'dark';

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="absolute inset-0">
        <VelvetVideo id={themedVideo('adminLoginLoop', 'adminLoginLoopDark', dark)} priority className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-br from-black/10 via-transparent to-black/30 dark:from-black/40 dark:to-black/60" />
      </div>
      <div className="relative flex min-h-dvh flex-col px-5 py-5 md:px-10">
        <div className="flex items-center justify-between">
          <span className="glass inline-flex items-center rounded-pill px-4 py-2">
            <VelvetLogo size={30} suffix="Admin" compact />
          </span>
          <ThemeToggle variant="icon" size="md" />
        </div>
        <div className="flex flex-1 items-center justify-center py-8 md:justify-end md:pr-[6vw]">
          <GlassCard radius="xl" padding="lg" className="w-full max-w-[460px]">
            <Suspense fallback={<PageLoading />}>{children}</Suspense>
          </GlassCard>
        </div>
        <p className="inline-flex items-center justify-center gap-1.5 text-center text-caption text-white/85">
          <Lock className="size-3.5" /> Restricted to Velvet Pitch staff. All access is logged and audited.
        </p>
      </div>
    </div>
  );
}
