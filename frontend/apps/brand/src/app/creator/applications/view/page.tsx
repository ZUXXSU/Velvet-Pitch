'use client';

import { ApplicationView } from '@/features/creator/application-view';
import { useIdParam } from '@/lib/use-id-param';

export default function CreatorApplicationPage() {
  return <ApplicationView id={useIdParam()} />;
}
