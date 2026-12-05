'use client';

import { GlassCard, GradientShell, VelvetLogo, ImageWithFallback, VelvetVideo, circleIconButtonClass } from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { ChevronLeft, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { PageLoading } from '@/components/app-shell';
import { routes } from '@/lib/routes';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith('/welcome')) return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
  return (
    <GradientShell decorated>
      <div className="mx-auto grid min-h-dvh grid-cols-1 w-full max-w-[1240px] gap-6 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:gap-10 lg:px-8 lg:py-8">
        <aside className="card-solid relative hidden overflow-hidden rounded-card-xl lg:block">
          <VelvetVideo id="authBrandLoop" priority className="absolute inset-0 dark:hidden" />
          <VelvetVideo id="authBrandLoopDark" priority className="absolute inset-0 hidden dark:block" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#3a0f2e]/70 via-[#d6277f]/10 to-transparent" />
          <div className="absolute left-6 top-6">
            <Link href={routes.home} className="inline-flex rounded-pill bg-surface-solid/80 px-4 py-2 backdrop-blur-xl">
              <VelvetLogo size={30} compact />
            </Link>
          </div>
          <div className="absolute inset-x-8 bottom-8 text-white">
            <p className="font-brand mb-2 text-[44px] leading-none text-white">Velvet Pitch</p>
            <p className="text-display">
              Work with creators who <span className="italic">deliver</span>.
            </p>
            <p className="mt-3 max-w-md text-body text-white/85">
              Verified Indian creators, trust scores and live post tracking — with contact details always protected.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-pill bg-white/15 px-4 py-2 text-label backdrop-blur-xl">
              <ShieldCheck className="size-4" /> GST invoices · Razorpay & Cashfree checkout
            </p>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col">
          <div className="mb-4 flex items-center justify-between lg:justify-end">
            <Link href={routes.home} aria-label="Back to home" className={circleIconButtonClass('muted', 'lg', 'lg:hidden')}>
              <ChevronLeft />
            </Link>
            <Link href={routes.home} className="lg:hidden" aria-label="Velvet Pitch home">
              <VelvetLogo size={32} compact />
            </Link>
            <Link href={routes.home} className="hidden text-label text-on-surface-variant hover:text-on-surface lg:inline">
              ← Back to home
            </Link>
          </div>

          <div className="relative mb-5 overflow-hidden rounded-card-xl shadow-soft lg:hidden">
            <div className="relative aspect-[16/9] w-full">
              <ImageWithFallback src={images.authBrandHero} fallback={images.webAuthPanel} alt="" fill priority />
            </div>
          </div>

          <div className="flex flex-1 items-start lg:items-center">
            <GlassCard radius="xl" padding="lg" className="w-full">
              <Suspense fallback={<PageLoading />}>{children}</Suspense>
            </GlassCard>
          </div>

          <p className="mt-6 text-center text-caption text-on-surface-variant">
            © {new Date().getFullYear()} Velvet Pitch · Contact details of creators are never shared with brands.
          </p>
        </section>
      </div>
    </GradientShell>
  );
}
