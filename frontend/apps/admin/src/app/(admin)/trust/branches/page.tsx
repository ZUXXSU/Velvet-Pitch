'use client';

import { RequirePermission } from '@/components/guards';
import { BranchRequests } from '@/features/trust/branch-requests';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.brandVerify}>
      <BranchRequests />
    </RequirePermission>
  );
}
