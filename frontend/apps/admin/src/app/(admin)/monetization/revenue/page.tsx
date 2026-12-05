'use client';

import { RequirePermission } from '@/components/guards';
import { RevenueDashboard } from '@/features/monetization/revenue-dashboard';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.billingRead}>
      <RevenueDashboard />
    </RequirePermission>
  );
}
