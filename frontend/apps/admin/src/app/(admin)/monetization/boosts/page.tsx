'use client';

import { RequirePermission } from '@/components/guards';
import { BoostInventory } from '@/features/monetization/boost-inventory';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <BoostInventory />
    </RequirePermission>
  );
}
