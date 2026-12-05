'use client';

import { PageHeader } from '@velvet/ui';
import { useState } from 'react';
import { BoostBuilder } from '@/features/growth/boost-builder';
import { BoostDashboard } from '@/features/growth/boost-dashboard';

export default function Page() {
  const [focus, setFocus] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Boosts" subtitle="Put your profile in the spotlight." />
      <BoostBuilder side="creator" onCreated={setFocus} />
      <BoostDashboard focus={focus} />
    </div>
  );
}
