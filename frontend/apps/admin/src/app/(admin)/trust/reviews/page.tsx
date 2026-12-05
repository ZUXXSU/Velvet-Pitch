'use client';

import { RequirePermission } from '@/components/guards';
import { ReviewsQueue } from '@/features/trust/reviews-queue';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.moderationManage}>
      <ReviewsQueue />
    </RequirePermission>
  );
}
