'use client';

import { useAdminCampaigns, type Campaign, type CampaignStatus } from '@velvet/api-client';
import {
  Avatar,
  CircleIconButton,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  SegmentedPills,
  StatusChip,
  TypeBadge,
  formatCount,
  formatDate,
  formatPaise,
  pillButtonClass,
  type DataTableColumn,
} from '@velvet/ui';
import { Download, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { ExportSheet, campaignExportFields } from '@/features/shared/export-sheet';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 20;
const statusValues = ['all', 'pending_review', 'live', 'draft', 'paused', 'completed', 'cancelled'] as const;
type StatusTab = (typeof statusValues)[number];

function CampaignsView() {
  const router = useRouter();
  const can = useCan();
  const [exportOpen, setExportOpen] = useState(false);
  const [state, setState] = useQueryStates(
    {
      q: parseAsString.withDefault(''),
      status: parseAsStringLiteral(statusValues).withDefault('all'),
      brandId: parseAsString,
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

  const query = {
    q: state.q || undefined,
    status: state.status === 'all' ? undefined : (state.status as CampaignStatus),
    brandId: state.brandId ?? undefined,
    page: state.page,
    pageSize: PAGE_SIZE,
    sort: state.sort,
  };
  const campaigns = useAdminCampaigns(query);

  const columns: DataTableColumn<Campaign>[] = [
    {
      id: 'title',
      header: 'Campaign',
      sortable: true,
      sortKey: 'title',
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={c.brand.logoUrl} name={c.brand.name} kind="brand" category={c.brand.category} size={40} />
          <div className="min-w-0">
            <p className="truncate text-label text-on-surface">{c.title}</p>
            <p className="truncate text-caption text-on-surface-variant">{c.brand.name}</p>
          </div>
        </div>
      ),
    },
    { id: 'type', header: 'Type', cell: (c) => <TypeBadge type={c.type} /> },
    { id: 'budget', header: 'Budget', align: 'right', hideOnMobile: true, cell: (c) => <span className="tabular">{formatPaise(c.type === 'paid' ? c.budgetPaise : c.productValuePaise)}</span> },
    { id: 'slots', header: 'Slots', align: 'right', cell: (c) => <span className="tabular">{c.slotsFilled}/{c.slots}</span> },
    { id: 'applicants', header: 'Applicants', align: 'right', sortable: true, sortKey: 'applicantsCount', hideOnMobile: true, cell: (c) => <span className="tabular">{formatCount(c.applicantsCount)}</span> },
    { id: 'deadline', header: 'Deadline', sortable: true, sortKey: 'deadline', hideOnMobile: true, cell: (c) => formatDate(c.deadline) },
    { id: 'status', header: 'Status', cell: (c) => <StatusChip status={c.status} size="sm" /> },
  ];

  const tabLabel: Record<StatusTab, string> = {
    all: 'All',
    pending_review: 'Review',
    live: 'Live',
    draft: 'Draft',
    paused: 'Paused',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="Campaigns"
        subtitle="All brand campaigns across Velvet Pitch."
        actions={
          <div className="flex gap-2">
            <PillButton size="md" variant="secondary" trailingIcon={<Download />} onClick={() => setExportOpen(true)}>
              Export
            </PillButton>
            {can(P.campaignCreate) ? (
              <Link href={routes.newCampaign()} className={pillButtonClass({ size: 'md' })}>
                <Plus className="mr-1.5 size-4" /> Create on behalf
              </Link>
            ) : null}
          </div>
        }
      />
      <GlassCard padding="md" className="space-y-3">
        <PillInput
          aria-label="Search campaigns"
          leadingIcon={<Search />}
          placeholder="Title or brand"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          trailing={search ? <CircleIconButton label="Clear" icon={<X />} size="sm" variant="ghost" onClick={() => setSearch('')} /> : undefined}
        />
        <div className="scrollbar-none -m-3 overflow-x-auto p-3">
          <SegmentedPills
            size="sm"
            value={state.status}
            onChange={(v) => void setState({ status: v === 'all' ? null : v, page: null })}
            options={statusValues.map((s) => ({ value: s, label: tabLabel[s] }))}
          />
        </div>
        {state.brandId ? (
          <button type="button" className="text-caption font-semibold text-accent-text hover:underline" onClick={() => void setState({ brandId: null, page: null })}>
            Showing one brand · clear
          </button>
        ) : null}
      </GlassCard>
      {campaigns.isError && !campaigns.data ? (
        <GlassCard>
          <ErrorState error={campaigns.error} onRetry={() => void campaigns.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={campaigns.data?.data ?? []}
          getRowId={(c) => c.id}
          loading={campaigns.isPending}
          sort={state.sort}
          onSortChange={(s) => void setState({ sort: s, page: null })}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={campaigns.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          onRowClick={(c) => router.push(routes.campaign(c.id))}
          emptyState={<EmptyState image="emptyCampaigns" title="No campaigns" description="Nothing matches these filters." />}
          caption="Campaigns"
        />
      )}
      <ExportSheet open={exportOpen} onOpenChange={setExportOpen} scope="admin_campaigns" title="Export campaigns" fields={campaignExportFields} filters={query} />
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <RequirePermission permission={P.campaignRead}>
      <CampaignsView />
    </RequirePermission>
  );
}
