'use client';

import { useAuth } from '@velvet/web-auth';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageLoading } from '@/components/guards';
import { routes } from '@/lib/routes';

export default function IndexPage() {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === 'authenticated') router.replace(routes.overview);
    else if (status === 'anonymous') router.replace(routes.login);
  }, [status, router]);
  return <PageLoading />;
}
