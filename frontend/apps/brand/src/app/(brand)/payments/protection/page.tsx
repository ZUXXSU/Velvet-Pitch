'use client';

import { PageHeader } from '@velvet/ui';
import { EscrowList } from '@/features/trustsafety/escrow-views';
import { routes } from '@/lib/routes';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Payment protection" subtitle="Creator fees held safely until you approve the content." />
      <EscrowList side="brand" hrefFor={routes.protectionDetail} />
    </div>
  );
}
