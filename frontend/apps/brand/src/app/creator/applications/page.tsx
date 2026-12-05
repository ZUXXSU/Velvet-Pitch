'use client';

import { useCreatorApplications, type ApplicationStatus } from '@velvet/api-client';
import {
  EmptyState,
  ErrorState,
  FilterChips,
  ImageWithFallback,
  PageHeader,
  Pagination,
  SkeletonList,
  StatusChip,
  categoryCover,
  formatDate,
  pillButtonClass,
} from '@velvet/ui';
import { ChevronRight, Compass } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { applicationStatusOptions } from '@/lib/labels';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 12;

export default function CreatorApplicationsPage() {
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const query = useCreatorApplications({ status: (status || undefined) as ApplicationStatus | undefined, page, pageSize: PAGE_SIZE });
  const list = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const label = (s: string) => applicationStatusOptions.find((o) => o.value === s)?.label ?? s.replace('_', ' ');

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="My applications" subtitle="Track every pitch from applied to paid." />
      <div className="min-w-0 overflow-x-auto scrollbar-none">
      <FilterChips
        ariaLabel="Application status"
        size="sm"
        wrap={false}
        options={applicationStatusOptions}
        selected={status ? [status as ApplicationStatus] : []}
        onToggle={(v) => {
          void setStatus(v === status ? null : v);
          void setPage(null);
        }}
      />
      </div>
      {query.isPending ? (
        <SkeletonList rows={5} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : list.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState
            image="emptyApplications"
            title={status ? `No ${label(status).toLowerCase()} applications` : 'No applications yet'}
            description="Find an opportunity you love and pitch yourself."
            action={
              <Link href={routes.creator.home} className={pillButtonClass({ variant: 'ink', size: 'md' })}>
                <Compass className="size-4" /> Discover
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <ul aria-label="Applications" className={`stagger-in grid grid-cols-1 gap-3 ${query.isFetching ? 'opacity-70 transition-opacity' : ''}`}>
            {list.map((a) => (
              <li key={a.id} className="min-w-0">
                <Link
                  href={routes.creator.application(a.id)}
                  className="glass press flex items-center gap-4 rounded-card p-3 transition-transform hover:-translate-y-0.5"
                >
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-[18px]">
                    <ImageWithFallback src={a.campaign.coverUrl} fallback={categoryCover(a.campaign.brand.category)} alt="" fill />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-on-surface">{a.campaign.title}</span>
                    <span className="block truncate text-caption text-on-surface-variant">
                      {a.campaign.brand.name} · applied {formatDate(a.appliedAt)}
                    </span>
                  </span>
                  <StatusChip status={a.status} label={label(a.status)} />
                  <ChevronRight className="size-5 shrink-0 text-on-surface-variant" />
                </Link>
              </li>
            ))}
          </ul>
          {total > PAGE_SIZE ? (
            <Pagination
              className="glass rounded-pill px-5 py-2"
              page={page}
              totalPages={Math.ceil(total / PAGE_SIZE)}
              total={total}
              pageSize={PAGE_SIZE}
              onPageChange={(p) => void setPage(p === 1 ? null : p)}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
