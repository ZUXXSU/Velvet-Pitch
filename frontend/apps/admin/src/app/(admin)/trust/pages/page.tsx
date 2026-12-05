'use client';

import { RequirePermission } from '@/components/guards';
import { MasterPages } from '@/features/trust/master-pages';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.brandRead}>
      <MasterPages />
    </RequirePermission>
  );
}
