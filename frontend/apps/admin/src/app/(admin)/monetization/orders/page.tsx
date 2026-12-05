'use client';

import { RequirePermission } from '@/components/guards';
import { OrdersAdmin } from '@/features/monetization/orders-admin';
import { P } from '@/lib/permissions';

export default function Page() {
  return (
    <RequirePermission permission={P.billingRead}>
      <OrdersAdmin />
    </RequirePermission>
  );
}
