'use client';

import { PageAnalyticsView } from '@/features/pages/page-analytics-view';
import { useIdParam } from '@/lib/use-id-param';

export default function PageAnalyticsPage() {
  const id = useIdParam();
  return <PageAnalyticsView pageId={id} />;
}
