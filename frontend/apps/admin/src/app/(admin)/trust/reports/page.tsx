'use client';

import { RequirePermission } from '@/components/guards';
import { ReportsQueue } from '@/features/trust/reports-queue';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.moderationManage}>
      <ReportsQueue />
    </RequirePermission>
  );
}
