'use client';

import { useAdminCampaigns, useCampaignRequests, useUpdateCampaignRequest, type CampaignRequest } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  Dialog,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  Pagination,
  PillButton,
  PillInput,
  SegmentedPills,
  SkeletonList,
  StatusChip,
  cn,
  formatDate,
  formatRelative,
  toast,
} from '@velvet/ui';
import { CircleCheck, CircleX, Hand, Link2, Megaphone, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';

const PAGE_SIZE = 20;
const statuses = ['new', 'in_progress', 'converted', 'rejected'] as const;
const labels: Record<(typeof statuses)[number], string> = { new: 'New', in_progress: 'In progress', converted: 'Converted', rejected: 'Rejected' };

function RequestsView() {
  const router = useRouter();
  const can = useCan();
  const [state, setState] = useQueryStates(
    { status: parseAsStringLiteral(statuses).withDefault('new'), page: parseAsInteger.withDefault(1) },
    { history: 'replace' },
  );
  const requests = useCampaignRequests({ status: state.status, page: state.page, pageSize: PAGE_SIZE, sort: '-createdAt' });
  const update = useUpdateCampaignRequest();
  const [linkFor, setLinkFor] = useState<CampaignRequest | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const setStatus = (r: CampaignRequest, status: CampaignRequest['status'], msg: string) =>
    update.mutate({ id: r.id, body: { status } }, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(errorMessage(e)) });

  const rows = requests.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Campaign requests" subtitle="Briefs brands asked Velvet Pitch to build." />
      <div className="scrollbar-none -my-3 overflow-x-auto px-3 py-3">
        <SegmentedPills value={state.status} onChange={(v) => void setState({ status: v, page: null })} options={statuses.map((s) => ({ value: s, label: labels[s] }))} />
      </div>
      {requests.isError && !requests.data ? (
        <GlassCard>
          <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
        </GlassCard>
      ) : requests.isPending ? (
        <SkeletonList rows={5} />
      ) : rows.length ? (
        <div className="space-y-3">
          {rows.map((r) => (
            <GlassCard key={r.id} className="space-y-3">
              <div className="flex items-start gap-3">
                <Avatar src={r.brand.logoUrl} name={r.brand.name} kind="brand" category={r.brand.category} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={routes.brand(r.brand.id)} className="text-title text-on-surface hover:underline">
                      {r.brand.name}
                    </Link>
                    <StatusChip status={r.status === 'new' ? 'pending' : r.status === 'converted' ? 'completed' : r.status === 'rejected' ? 'void' : 'processing'} label={labels[r.status] ?? r.status} size="sm" />
                  </div>
                  <p className="text-caption text-on-surface-variant">
                    {formatDate(r.createdAt)} · {formatRelative(r.createdAt)}
                  </p>
                </div>
                {can(P.campaignRequestManage) ? (
                  <ActionMenu
                    items={[
                      ...(r.status === 'new'
                        ? [{ key: 'take', label: 'Take ownership', icon: <Hand />, onSelect: () => setStatus(r, 'in_progress', 'Assigned to you') }]
                        : []),
                      ...(can(P.campaignCreate) && r.status !== 'converted'
                        ? [
                            {
                              key: 'create',
                              label: 'Create campaign',
                              icon: <Megaphone />,
                              onSelect: () =>
                                router.push(`${routes.newCampaign(r.brand.id, r.id)}&brief=${encodeURIComponent(r.brief.slice(0, 1500))}`),
                            },
                          ]
                        : []),
                      ...(r.status !== 'converted' ? [{ key: 'link', label: 'Link existing campaign', icon: <Link2 />, onSelect: () => setLinkFor(r) }] : []),
                      ...(r.status !== 'rejected' ? [{ key: 'close', label: 'Reject request', icon: <CircleX />, destructive: true, onSelect: () => setStatus(r, 'rejected', 'Request rejected') }] : []),
                      ...(r.status === 'rejected' ? [{ key: 'reopen', label: 'Reopen', icon: <CircleCheck />, onSelect: () => setStatus(r, 'new', 'Request reopened') }] : []),
                    ]}
                  />
                ) : null}
              </div>
              <p className={cn('whitespace-pre-line text-body text-on-surface', expanded !== r.id && 'line-clamp-3')}>{r.brief}</p>
              <div className="flex flex-wrap items-center gap-3">
                {r.brief.length > 240 ? (
                  <button type="button" className="text-label text-accent-text hover:underline" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                    {expanded === r.id ? 'Show less' : 'Read full brief'}
                  </button>
                ) : null}
                {r.campaignId ? (
                  <Link href={routes.campaign(r.campaignId)} className="inline-flex items-center gap-1 text-label text-accent-text hover:underline">
                    <Megaphone className="size-4" /> Linked campaign
                  </Link>
                ) : null}
              </div>
            </GlassCard>
          ))}
          <Pagination
            page={state.page}
            pageSize={PAGE_SIZE}
            total={requests.data?.meta.total ?? 0}
            totalPages={Math.max(1, Math.ceil((requests.data?.meta.total ?? 0) / PAGE_SIZE))}
            onPageChange={(p) => void setState({ page: p })}
          />
        </div>
      ) : (
        <GlassCard>
          <EmptyState image="emptyCampaigns" title={`No ${labels[state.status].toLowerCase()} requests`} description="New briefs from brands appear here." />
        </GlassCard>
      )}
      <LinkCampaignDialog request={linkFor} onClose={() => setLinkFor(null)} />
    </div>
  );
}

function LinkCampaignDialog({ request, onClose }: { request: CampaignRequest | null; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const campaigns = useAdminCampaigns({ brandId: request?.brand.id, q: q || undefined, pageSize: 20 });
  const update = useUpdateCampaignRequest();
  return (
    <Dialog
      open={!!request}
      onOpenChange={(o) => {
        if (!o) {
          setPicked(null);
          onClose();
        }
      }}
      title="Link a campaign"
      description={request ? `Campaigns for ${request.brand.name}` : undefined}
      footer={
        <PillButton
          fullWidth
          disabled={!picked}
          loading={update.isPending}
          onClick={() =>
            request &&
            picked &&
            update.mutate(
              { id: request.id, body: { status: 'converted', campaignId: picked } },
              {
                onSuccess: () => {
                  toast.success('Request linked and converted');
                  setPicked(null);
                  onClose();
                },
                onError: (e) => toast.error(errorMessage(e)),
              },
            )
          }
        >
          Link campaign
        </PillButton>
      }
    >
      <div className="space-y-3">
        <PillInput leadingIcon={<Search />} placeholder="Search title" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {(campaigns.data?.data ?? []).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setPicked(c.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-left ring-1',
                  picked === c.id ? 'bg-accent-soft ring-accent' : 'bg-surface-solid ring-outline',
                )}
              >
                <span className="min-w-0 truncate text-label text-on-surface">{c.title}</span>
                <StatusChip status={c.status} size="sm" />
              </button>
            </li>
          ))}
          {campaigns.data && !campaigns.data.data.length ? <p className="py-6 text-center text-caption text-on-surface-variant">No campaigns for this brand.</p> : null}
        </ul>
      </div>
    </Dialog>
  );
}

export default function CampaignRequestsPage() {
  return (
    <RequirePermission permission={P.campaignRequestManage}>
      <RequestsView />
    </RequirePermission>
  );
}
