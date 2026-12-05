'use client';

import { RequirePermission } from '@/components/guards';
import { ReferralPrizesAdmin } from '@/features/growthpush/referral-prizes';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.feeRuleManage}>
      <ReferralPrizesAdmin />
    </RequirePermission>
  );
}
