'use client';

import { useMyPage, useUpdatePage } from '@velvet/api-client';
import { ErrorState, PageHeader, SkeletonCard, pillButtonClass, toast } from '@velvet/ui';
import { BarChart3, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { BranchRequestCard } from '@/features/pages/branch-request';
import { PageAccounts } from '@/features/pages/page-accounts';
import { PageForm } from '@/features/pages/page-form';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function EditPagePage() {
  const id = useIdParam();
  const query = useMyPage(id);
  const update = useUpdatePage();
  const page = query.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        align="start"
        backHref={routes.myPages}
        title={page?.name ?? 'Edit page'}
        subtitle="Update how your page looks to creators."
        actions={
          page ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link href={routes.pageAnalytics(page.id)} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                <BarChart3 className="size-4" /> Analytics
              </Link>
              <Link href={routes.publicPage(page.slug)} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                <ExternalLink className="size-4" /> View
              </Link>
            </div>
          ) : undefined
        }
      />
      {query.isPending ? (
        <SkeletonCard lines={6} />
      ) : query.isError || !page ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <PageForm
            key={page.id}
            initial={page}
            submitLabel="Save changes"
            onSubmit={async (body) => {
              await update.mutateAsync({ id: page.id, body });
              toast.success('Page saved');
            }}
          />
          <PageAccounts page={page} />
          <BranchRequestCard page={page} />
        </>
      )}
    </div>
  );
}
