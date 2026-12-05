'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageLoading } from '@/components/guards';
import { routes } from '@/lib/routes';

export default function PrivacyIndex() {
  const router = useRouter();
  useEffect(() => router.replace(routes.dsr), [router]);
  return <PageLoading />;
}
