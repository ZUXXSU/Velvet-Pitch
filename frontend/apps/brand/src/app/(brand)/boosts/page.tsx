'use client';

import { PageHeader } from '@velvet/ui';
import { BoostBuilder } from '@/features/growth/boost-builder';
import { BoostDashboard } from '@/features/growth/boost-dashboard';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Boosts" subtitle="Put your campaigns and pages in the spotlight." />
      <BoostBuilder side="brand" />
      <BoostDashboard />
    </div>
  );
}
