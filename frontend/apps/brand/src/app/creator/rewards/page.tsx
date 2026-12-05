'use client';

import { PageHeader } from '@velvet/ui';
import { RewardsView } from '@/features/growth/rewards-view';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Rewards" subtitle="Streaks, missions and achievements that pay out in gems." />
      <RewardsView />
    </div>
  );
}
