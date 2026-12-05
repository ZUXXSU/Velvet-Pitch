'use client';

import { adminApi, useAdminApprovals, useAdminCampaigns, useAdminDecide, type Application, type ApplicationDecision } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  DataTable,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillSelect,
  StatusChip,
  TrustBadge,
  formatCount,
  formatPercent,
  formatRelative,
  toast,
  type DataTableColumn,
} from '@velvet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Star, Wand2, X } from 'lucide-react';
import Link from 'next/link';
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { RequirePermission } from '@/components/guards';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 25;

function ruleHit(a: Application): string | null {
  const ev = a.timeline.find((t) => /auto|rule/i.test(t.event));
  return ev ? ev.event.replace(/_/g, ' ') : null;
}

function ApprovalsView() {
  const qc = useQueryClient();
  const [state, setState] = useQueryStates(
    { campaignId: parseAsString, page: parseAsInteger.withDefault(1), sort: parseAsString.withDefault('appliedAt') },
    { history: 'replace' },
  );
  const approvals = useAdminApprovals({ campaignId: state.campaignId ?? undefined, page: state.page, pageSize: PAGE_SIZE, sort: state.sort });
  const campaigns = useAdminCampaigns({ status: 'live', pageSize: 100 });
  const decide = useAdminDecide();
  const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<string[] | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const one = (id: string, action: ApplicationDecision, reason?: string) =>
    decide.mutate(
      { id, action, reason },
      {
        onSuccess: () => {
          toast.success(action === 'approve' ? 'Approved' : action === 'shortlist' ? 'Shortlisted — moved to execution' : 'Rejected');
          setRejecting(null);
          setSelected((s) => s.filter((x) => x !== id));
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const bulk = async (ids: string[], action: ApplicationDecision, reason?: string) => {
    if (ids.length === 1) {
      one(ids[0] as string, action, reason);
      return;
    }
    setBulkBusy(true);
    const results = await Promise.allSettled(ids.map((id) => adminApi.decide(id, action, reason)));
    setBulkBusy(false);
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - ok;
    await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'approvals'] }), qc.invalidateQueries({ queryKey: ['admin', 'execution'] })]);
    setSelected([]);
    setRejecting(null);
    if (ok) toast.success(`${ok} application${ok === 1 ? '' : 's'} updated`, { description: failed ? `${failed} failed — already decided or closed.` : undefined });
    else toast.error('No applications were updated.');
  };

  const columns: DataTableColumn<Application>[] = [
    {
      id: 'creator',
      header: 'Creator',
      cell: (a) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={a.creator?.avatarUrl} name={a.creator?.name} size={40} />
          <div className="min-w-0">
            {a.creator ? (
              <Link href={routes.creator(a.creator.id)} onClick={(e) => e.stopPropagation()} className="truncate text-label text-on-surface hover:underline">
                {a.creator.name}
              </Link>
            ) : (
              <p className="text-label text-on-surface">Creator</p>
            )}
            <p className="truncate text-caption text-on-surface-variant">
              @{a.creator?.handle?.replace(/^@/, '')} · {a.creator?.tier}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: 'campaign',
      header: 'Campaign',
      hideOnMobile: true,
      cell: (a) => (
        <div className="min-w-0">
          <Link href={routes.campaign(a.campaign.id)} onClick={(e) => e.stopPropagation()} className="truncate text-label text-on-surface hover:underline">
            {a.campaign.title}
          </Link>
          <p className="truncate text-caption text-on-surface-variant">{a.campaign.brand?.name}</p>
        </div>
      ),
    },
    { id: 'followers', header: 'Followers', align: 'right', cell: (a) => <span className="tabular">{formatCount(a.creator?.followers)}</span> },
    { id: 'er', header: 'ER', align: 'right', cell: (a) => <span className="tabular">{formatPercent(a.creator?.engagementRate)}</span> },
    { id: 'trust', header: 'Trust', cell: (a) => (a.creator ? <TrustBadge score={a.creator.trustScore} band={a.creator.trustBand} showLabel={false} /> : '—') },
    {
      id: 'rule',
      header: 'Rule',
      hideOnMobile: true,
      cell: (a) => {
        const hit = ruleHit(a);
        return hit ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-secondary/20 px-2.5 py-1 text-caption font-medium text-on-surface">
            <Wand2 className="size-3.5" /> {hit}
          </span>
        ) : (
          <StatusChip status={a.status} size="sm" />
        );
      },
    },
    { id: 'applied', header: 'Applied', sortable: true, sortKey: 'appliedAt', hideOnMobile: true, cell: (a) => formatRelative(a.appliedAt) },
    {
      id: 'actions',
      header: '',
      align: 'right',
      cell: (a) => (
        <div onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            size="sm"
            items={[
              { key: 'approve', label: 'Approve', icon: <Check />, onSelect: () => one(a.id, 'approve') },
              { key: 'shortlist', label: 'Shortlist', icon: <Star />, onSelect: () => one(a.id, 'shortlist') },
              { key: 'reject', label: 'Reject…', icon: <X />, destructive: true, onSelect: () => setRejecting([a.id]) },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Approvals" subtitle="Applications delegated to Velvet Pitch and auto-approve rule hits." />
      <GlassCard padding="md" className="flex flex-col gap-3 md:flex-row md:items-end">
        <PillSelect
          label="Campaign"
          containerClassName="md:w-96"
          placeholder="All delegated campaigns"
          options={(campaigns.data?.data ?? []).map((c) => ({ value: c.id, label: `${c.title} · ${c.brand.name}` }))}
          value={state.campaignId ?? ''}
          onChange={(e) => {
            setSelected([]);
            void setState({ campaignId: e.target.value || null, page: null });
          }}
        />
        <p className="text-caption text-on-surface-variant md:pb-4">{formatCount(approvals.data?.meta.total ?? 0)} waiting</p>
      </GlassCard>
      {approvals.isError && !approvals.data ? (
        <GlassCard>
          <ErrorState error={approvals.error} onRetry={() => void approvals.refetch()} />
        </GlassCard>
      ) : (
        <DataTable
          columns={columns}
          data={approvals.data?.data ?? []}
          getRowId={(a) => a.id}
          loading={approvals.isPending}
          sort={state.sort}
          onSortChange={(s) => void setState({ sort: s, page: null })}
          page={state.page}
          pageSize={PAGE_SIZE}
          total={approvals.data?.meta.total ?? 0}
          onPageChange={(p) => void setState({ page: p })}
          selectable
          selectedIds={selected}
          onSelectedIdsChange={setSelected}
          bulkActions={(ids) => (
            <div className="flex flex-wrap gap-2">
              <PillButton size="sm" trailingIcon={null} loading={bulkBusy} onClick={() => void bulk(ids, 'approve')}>
                Approve {ids.length}
              </PillButton>
              <PillButton size="sm" variant="secondary" trailingIcon={null} disabled={bulkBusy} onClick={() => void bulk(ids, 'shortlist')}>
                Shortlist
              </PillButton>
              <PillButton size="sm" variant="danger" trailingIcon={null} disabled={bulkBusy} onClick={() => setRejecting(ids)}>
                Reject
              </PillButton>
            </div>
          )}
          emptyState={<EmptyState image="emptyApplicants" title="Queue is clear" description="No delegated applications are waiting." />}
          caption="Approvals"
        />
      )}
      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(o) => {
          if (!o) setRejecting(null);
        }}
        title={rejecting && rejecting.length > 1 ? `Reject ${rejecting.length} applications?` : 'Reject application?'}
        description="The creator is notified with this reason. Credits are refunded per policy."
        confirmLabel="Reject"
        destructive
        loading={decide.isPending || bulkBusy}
        onConfirm={(reason) => rejecting && void bulk(rejecting, 'reject', reason)}
      />
    </div>
  );
}

export default function ApprovalsPage() {
  return (
    <RequirePermission permission={P.applicationDecide}>
      <ApprovalsView />
    </RequirePermission>
  );
}
