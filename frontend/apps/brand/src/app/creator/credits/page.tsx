'use client';

import { PageHeader } from '@velvet/ui';
import { CreditPacks } from '@/features/growth/credit-packs';
import { OffersBanner } from '@/features/growth/offers-banner';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Application credits" subtitle="Top up credits with gems or INR. Bought credits never expire." />
      <OffersBanner />
      <CreditPacks />
    </div>
  );
}
