'use client';

import { RequirePermission } from '@/components/guards';
import { PushOverview } from '@/features/growthpush/push-overview';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.billingRead}>
      <PushOverview />
    </RequirePermission>
  );
}
