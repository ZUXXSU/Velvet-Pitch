'use client';

import { PageHeader } from '@velvet/ui';
import { NotificationCenter } from '@/features/growthpush/notification-center';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Notification settings" subtitle="Choose what reaches your phone and browser, and when." />
      <NotificationCenter />
    </div>
  );
}
