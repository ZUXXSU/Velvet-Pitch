'use client';

import { RequirePermission } from '@/components/guards';
import { FestiveAdmin } from '@/features/growthpush/festive-admin';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <FestiveAdmin />
    </RequirePermission>
  );
}
