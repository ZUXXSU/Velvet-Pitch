'use client';

import { RequirePermission } from '@/components/guards';
import { EnforcementConsole } from '@/features/trust/enforcement-console';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.moderationManage}>
      <EnforcementConsole />
    </RequirePermission>
  );
}
