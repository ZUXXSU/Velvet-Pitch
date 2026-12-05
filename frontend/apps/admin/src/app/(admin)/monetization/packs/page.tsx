'use client';

import { RequirePermission } from '@/components/guards';
import { PacksAdmin } from '@/features/monetization/packs-admin';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <PacksAdmin />
    </RequirePermission>
  );
}
