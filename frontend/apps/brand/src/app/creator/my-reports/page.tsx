'use client';

import { PageHeader } from '@velvet/ui';
import { MyReportsView } from '@/features/trust/my-reports-view';

export default function Page() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader align="start" title="My reports" subtitle="Track what you've reported and how our trust team resolved it." />
      <MyReportsView />
    </div>
  );
}
