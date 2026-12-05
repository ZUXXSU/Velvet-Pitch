'use client';

import { Inbox } from '@/features/workflow/inbox';
import { routes } from '@/lib/routes';

export default function BrandMessagesPage() {
  return <Inbox side="brand" threadHref={routes.thread} />;
}
