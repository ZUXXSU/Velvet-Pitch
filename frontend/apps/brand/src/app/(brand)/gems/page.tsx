'use client';

import { PageHeader } from '@velvet/ui';
import { GemShop } from '@/features/growth/gem-shop';
import { OffersBanner } from '@/features/growth/offers-banner';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Gem shop" subtitle="Velvet Gems power boosts and perks. Paid gems never expire." />
      <OffersBanner />
      <GemShop audience="brand" />
    </div>
  );
}
