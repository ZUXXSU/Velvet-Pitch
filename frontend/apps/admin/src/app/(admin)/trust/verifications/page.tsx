'use client';

import { RequirePermission } from '@/components/guards';
import { VerificationRequests } from '@/features/trustsafety/verification-requests';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.brandVerify}>
      <VerificationRequests />
    </RequirePermission>
  );
}
