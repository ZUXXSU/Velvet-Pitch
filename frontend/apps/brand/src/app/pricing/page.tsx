'use client';

import { GradientShell, PageTransition, SegmentedPills, VelvetLogo, pillButtonClass } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import Link from 'next/link';
import { useState } from 'react';
import { OffersBanner } from '@/features/growth/offers-banner';
import { PricingView } from '@/features/growth/pricing-view';
import { routes } from '@/lib/routes';

export default function PricingPage() {
  const { user } = useAuth();
  const [audience, setAudience] = useState<'creator' | 'brand'>(user?.kind === 'creator' ? 'creator' : 'brand');
  return (
    <GradientShell decorated>
      <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6">
        <div className="mb-8 flex items-center justify-between">
          <Link href={routes.home} aria-label="Velvet Pitch home">
            <VelvetLogo size={36} compact />
          </Link>
          <Link href={user ? routes.space : routes.login} className={pillButtonClass({ size: 'sm' })}>
            {user ? 'Open app' : 'Sign in'}
          </Link>
        </div>
        <main id="main">
          <PageTransition>
            <div className="fade-up mb-8 space-y-3 text-center">
              <h1 className="font-display text-display text-on-surface">
                Plans that make you <span className="italic text-accent">shine</span>
              </h1>
              <p className="text-body text-on-surface-variant">Every plan includes protected contacts, trust scores and live post tracking.</p>
              <div className="flex justify-center">
                <SegmentedPills
                  ariaLabel="Plans for"
                  value={audience}
                  onChange={setAudience}
                  options={[
                    { value: 'brand', label: 'For brands' },
                    { value: 'creator', label: 'For creators' },
                  ]}
                />
              </div>
            </div>
            {user ? <OffersBanner className="mb-6" /> : null}
            <PricingView key={audience} audience={audience} interactive={!!user} />
          </PageTransition>
        </main>
      </div>
    </GradientShell>
  );
}
