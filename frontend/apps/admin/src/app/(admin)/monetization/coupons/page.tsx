'use client';

import { RequirePermission } from '@/components/guards';
import { CouponsAdmin } from '@/features/monetization/coupons-admin';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <CouponsAdmin />
    </RequirePermission>
  );
}
