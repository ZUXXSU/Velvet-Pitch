'use client';

import { Inbox } from '@/features/workflow/inbox';
import { routes } from '@/lib/routes';

export default function CreatorMessagesPage() {
  return <Inbox side="creator" threadHref={routes.creator.thread} />;
}
