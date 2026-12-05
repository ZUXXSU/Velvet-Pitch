'use client';

import { useCampaigns, type Campaign, type CampaignStatus } from '@velvet/api-client';
import {
  EmptyState,
  ErrorState,
  MediaCard,
  PageHeader,
  Pagination,
  PillInput,
  SegmentedPills,
  SkeletonGrid,
  StatusChip,
  TypeBadge,
  categoryCover,
  circleIconButtonClass,
  formatDate,
  formatPaise,
  pillButtonClass,
} from '@velvet/ui';
import { CalendarDays, Plus, Search, Users, UserCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';
import { campaignTabs } from '@/lib/labels';
import { routes } from '@/lib/routes';

const statusValues = ['live', 'draft', 'completed', 'paused'] as const;
const PAGE_SIZE = 12;

function campaignValue(c: Campaign): string {
  const v = c.type === 'paid' ? c.budgetPaise : c.productValuePaise;
  return typeof v === 'number' ? `${formatPaise(v)}${c.type === 'barter' ? ' value' : ''} / creator` : '—';
}

export default function CampaignsPage() {
  const router = useRouter();
  const [status, setStatus] = useQueryState('status', parseAsStringLiteral(statusValues).withDefault('live'));
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [search, setSearch] = useState(q);

  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => {
      void setQ(search.trim() ? search.trim() : null);
      void setPage(null);
    }, 300);
    return () => clearTimeout(t);
  }, [search, q, setQ, setPage]);

  const query = useCampaigns({ status: status as CampaignStatus, q: q || undefined, page, pageSize: PAGE_SIZE });
  const list = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Campaigns"
        subtitle="Create, publish and track every creator campaign."
        actions={
          <>
          <Link href={routes.templates} className={pillButtonClass({ variant: 'secondary', size: 'md' })}>
            Templates
          </Link>
          <Link href={routes.newCampaign} aria-label="New campaign" title="New campaign" className={circleIconButtonClass('ink', 'lg')}>
            <Plus />
          </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <SegmentedPills<CampaignStatus>
          ariaLabel="Campaign status"
          value={status}
          onChange={(v) => {
            void setStatus(v === 'live' ? null : (v as (typeof statusValues)[number]));
            void setPage(null);
          }}
          options={campaignTabs}
        />
        <PillInput
          aria-label="Search campaigns"
          type="search"
          placeholder="Search campaigns"
          leadingIcon={<Search />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          containerClassName="md:w-80"
          trailing={
            search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className={circleIconButtonClass('muted', 'md')}
              >
                <X />
              </button>
            ) : undefined
          }
        />
      </div>

      {query.isPending ? (
        <SkeletonGrid count={6} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : list.length === 0 ? (
        <div className="card-solid rounded-card-xl">
          <EmptyState
            image={q ? 'emptySearch' : 'emptyCampaigns'}
            title={q ? 'No campaigns match your search' : `No ${status} campaigns yet`}
            description={
              q ? 'Try a different keyword or switch tabs.' : 'Launch a paid or barter campaign and start receiving creator applications.'
            }
            action={
              q ? undefined : (
                <Link href={routes.newCampaign} className={pillButtonClass({ variant: 'ink', size: 'md' })}>
                  <Plus className="size-4" /> New campaign
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className={`stagger-in grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${query.isFetching ? 'opacity-70 transition-opacity' : ''}`}>
            {list.map((c, i) => (
              <MediaCard
                key={c.id}
                image={c.coverUrl}
                fallback={categoryCover(c.criteria.category ?? c.brand.category)}
                alt={c.title}
                live={c.status === 'live'}
                priority={i < 3}
                topLeft={<TypeBadge type={c.type} />}
                stats={[
                  { icon: <Users />, value: c.applicantsCount, label: 'applicants' },
                  { icon: <UserCheck />, value: `${c.slotsFilled}/${c.slots}`, label: 'slots filled' },
                ]}
                title={c.title}
                subtitle={
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3.5" /> Deadline {formatDate(c.deadline)}
                  </span>
                }
                meta={
                  <>
                    <StatusChip status={c.status} />
                    <span className="text-label font-semibold tabular text-on-surface">{campaignValue(c)}</span>
                  </>
                }
                onClick={() => router.push(routes.campaign(c.id))}
              />
            ))}
          </div>
          {totalPages > 1 ? (
            <Pagination
              className="glass rounded-pill px-5 py-2"
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={PAGE_SIZE}
              onPageChange={(p) => {
                void setPage(p === 1 ? null : p);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
