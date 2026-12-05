'use client';

import { RequirePermission } from '@/components/guards';
import { VerificationQueue } from '@/features/trust/verification-queue';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.brandVerify}>
      <VerificationQueue />
    </RequirePermission>
  );
}
