'use client';

import { RequirePermission } from '@/components/guards';
import { AudienceQueue } from '@/features/trustsafety/audience-queue';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.creatorRead}>
      <AudienceQueue />
    </RequirePermission>
  );
}
