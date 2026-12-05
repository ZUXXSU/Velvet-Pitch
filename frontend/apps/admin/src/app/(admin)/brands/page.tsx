'use client';

import { useAdminBrands, type AdminBrandDetail } from '@velvet/api-client';
import {
  Avatar,
  CircleIconButton,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillInput,
  SegmentedPills,
  StatusChip,
  formatCount,
  formatDate,
  pillButtonClass,
  type DataTableColumn,
} from '@velvet/ui';
import { BadgeCheck, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 20;
const verifiedValues = ['all', 'verified', 'unverified'] as const;

function BrandsView() {
  const router = useRouter();
  const can = useCan();
  const [state, setState] = useQueryStates(
    {
      q: parseAsString.withDefault(''),
      verified: parseAsStringLiteral(verifiedValues).withDefault('all'),
      page: parseAsInteger.withDefault(1),
      sort: parseAsString.withDefault('-createdAt'),
    },
    { history: 'replace' },
  );
  const [search, setSearch] = useState(state.q);

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== state.q) void setState({ q: search || null, page: null });
    }, 350);
    return () => clearTimeout(t);
  }, [search, state.q, setState]);

  const brands = useAdminBrands({
    q: state.q || undefined,
    verified: state.verified === 'all' ? undefined : state.verified === 'verified',
    page: state.page,
    pageSize: PAGE_SIZE,
    sort: state.sort,
  });

  const rows = (brands.data?.data ?? []) as AdminBrandDetail[];

  const columns: DataTableColumn<AdminBrandDetail>[] = [
    {
      id: 'brand',
      header: 'Brand',
      sortable: true,
      sortKey: 'name',
      cell: (b) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={b.logoUrl} name={b.name} kind="brand" category={b.category} size={40} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-label text-on-surface">
              {b.name}
              {b.verified ? <BadgeCheck className="size-4 shrink-0 text-info" aria-label="Verified" /> : null}
            </p>
            <p className="truncate text-caption capitalize text-on-surface-variant">{b.category}</p>
          </div>
        </div>
      ),
    },
    { id: 'city', header: 'City', hideOnMobile: true, cell: (b) => b.city || '—' },
    { id: 'gstin', header: 'GSTIN', hideOnMobile: true, cell: (b) => <span className="font-mono text-caption">{b.gstin ?? '—'}</span> },
    { id: 'members', header: 'Members', align: 'right', cell: (b) => <span className="tabular">{formatCount(b.membersCount ?? b.members)}</span> },
    {
      id: 'campaigns',
      header: 'Live / total',
      align: 'right',
      cell: (b) => (
        <span className="tabular">
          {formatCount(b.liveCampaignsCount ?? b.liveCampaigns)} / {formatCount(b.campaignsCount)}
        </span>
      ),
    },
    { id: 'status', header: 'Status', cell: (b) => <StatusChip status={b.verified ? 'verified' : (b.status ?? 'pending')} label={b.verified ? 'Verified' : (b.status ?? 'Pending').replace(/_/g, ' ')} size="sm" /> },
    { id: 'created', header: 'Joined', sortable: true, sortKey: 'createdAt', hideOnMobile: true, cell: (b) => formatDate(b.createdAt) },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Brands"
        subtitle="Verify, onboard and support brand workspaces."
        actions={
          can(P.brandCreate) ? (
            <Link href={routes.newBrand} className={pillButtonClass({ size: 'md' })}>
              <Plus className="mr-1.5 size-4" /> Onboard brand
            </Link>
          ) : null
        }
      />
      <GlassCard padding="md" className="flex flex-col gap-3 md:flex-row md:items-center">
        <PillInput
          aria-label="Search brands"
          containerClassName="flex-1"
          leadingIcon={<Search />}
          placeholder="Brand name, GSTIN or city"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          trailing={search ? <CircleIconButton label="Clear" icon={<X />} size="sm" variant="ghost" onClick={() => setSearch('')} /> : undefined}
        />
        <SegmentedPills
          value={state.verified}
          onChange={(v) => void setState({ verified: v === 'all' ? null : v, page: null })}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unverified', label: 'To verify' },
            { value: 'verified', label: 'Verified' },
          ]}
        />
      </GlassCard>
      {brands.isError && !brands.data ? (
        <GlassCard>
          <ErrorState error={brands.error} onRetry={() => void brands.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(b) => b.id}
          loading={brands.isPending}
          sort={state.sort}
          onSortChange={(s) => void setState({ sort: s, page: null })}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={brands.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          onRowClick={(b) => router.push(routes.brand(b.id))}
          emptyState={<EmptyState image="emptySearch" title="No brands found" description="Try a different search or filter." />}
          caption="Brands"
        />
      )}
    </div>
  );
}

export default function BrandsPage() {
  return (
    <RequirePermission permission={P.brandRead}>
      <BrandsView />
    </RequirePermission>
  );
}
