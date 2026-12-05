'use client';

import { PageHeader } from '@velvet/ui';
import { SponsoredResults } from '@/features/growthpush/sponsored-results';
import { routes } from '@/lib/routes';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Sponsored results" subtitle="How your sponsored feed and search slots are performing." />
      <SponsoredResults boostsHref={routes.boosts} />
    </div>
  );
}
