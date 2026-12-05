'use client';

import { PageHeader } from '@velvet/ui';
import { BrandVerify } from '@/features/trustsafety/brand-verify';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Business verification" subtitle="Verify your GSTIN in seconds and earn the verified badge." />
      <BrandVerify />
    </div>
  );
}
