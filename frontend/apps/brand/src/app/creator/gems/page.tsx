'use client';

import { PageHeader, pillButtonClass } from '@velvet/ui';
import { Ticket } from 'lucide-react';
import Link from 'next/link';
import { GemShop } from '@/features/growth/gem-shop';
import { OffersBanner } from '@/features/growth/offers-banner';
import { routes } from '@/lib/routes';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Gem shop" subtitle="Velvet Gems power boosts and perks. Paid gems never expire." />
      <OffersBanner />
      <Link href={routes.creator.credits} className={pillButtonClass({ size: 'sm', variant: 'secondary' })}>
        <Ticket className="size-4" /> Buy application credits
      </Link>
      <GemShop audience="creator" />
    </div>
  );
}
