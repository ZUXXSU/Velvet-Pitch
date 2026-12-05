'use client';

import { RequirePermission } from '@/components/guards';
import { SponsoredInventoryAdmin } from '@/features/growthpush/sponsored-inventory';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <SponsoredInventoryAdmin />
    </RequirePermission>
  );
}
