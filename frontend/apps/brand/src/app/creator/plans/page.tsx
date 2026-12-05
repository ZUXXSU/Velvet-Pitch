'use client';

import { PageHeader } from '@velvet/ui';
import { PricingView } from '@/features/growth/pricing-view';
import { SubscriptionPanel } from '@/features/growth/subscription-panel';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Plans" subtitle="Glow up your creator account. Switch or cancel any time." />
      <SubscriptionPanel />
      <PricingView audience="creator" />
    </div>
  );
}
