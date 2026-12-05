'use client';

import { RequirePermission } from '@/components/guards';
import { EscrowConsole } from '@/features/trustsafety/escrow-console';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.applicationDecide}>
      <EscrowConsole />
    </RequirePermission>
  );
}
