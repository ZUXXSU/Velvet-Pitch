'use client';

import { RequirePermission } from '@/components/guards';
import { PlansAdmin } from '@/features/monetization/plans-admin';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <PlansAdmin />
    </RequirePermission>
  );
}
