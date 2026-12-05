'use client';

import { useAdminApprovals, useAdminCampaign, useUpdateAdminCampaign, type CampaignStatus } from '@velvet/api-client';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  PageHeader,
  PillButton,
  SkeletonCard,
  StatusChip,
  TrustBadge,
  TypeBadge,
  categoryCover,
  daysUntil,
  formatCount,
  formatDate,
  formatPaise,
  formatPercent,
  pillButtonClass,
  toast,
} from '@velvet/ui';
import { CheckCheck, CirclePause, CirclePlay, CircleStop, Rocket, ScrollText } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { KeyValue, KeyValueGrid } from '@/features/shared/kv';
import { errorMessage } from '@/lib/errors';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

type Action = { status: CampaignStatus; label: string; description: string; destructive?: boolean };

function CampaignView() {
  const id = useIdParam();
  const can = useCan();
  const campaign = useAdminCampaign(id);
  const approvals = useAdminApprovals({ campaignId: id ?? undefined, pageSize: 10 });
  const update = useUpdateAdminCampaign();
  const [action, setAction] = useState<Action | null>(null);

  if (!id) return <GlassCard><EmptyState image="emptyCampaigns" title="No campaign selected" /></GlassCard>;
  if (campaign.isPending) return <div className="space-y-4"><SkeletonCard media lines={4} /><SkeletonCard lines={5} /></div>;
  if (campaign.isError || !campaign.data) {
    return (
      <GlassCard>
        <ErrorState error={campaign.error} onRetry={() => void campaign.refetch()} />
      </GlassCard>
    );
  }
  const c = campaign.data;
  const days = daysUntil(c.deadline);

  const actions: Action[] = [];
  if (can(P.campaignPublish) && (c.status === 'draft' || c.status === 'pending_review'))
    actions.push({ status: 'live', label: 'Publish', description: 'The campaign goes live for eligible creators immediately.' });
  if (can(P.campaignUpdate) && c.status === 'live') actions.push({ status: 'paused', label: 'Pause', description: 'Creators can’t apply while paused.' });
  if (can(P.campaignUpdate) && c.status === 'paused') actions.push({ status: 'live', label: 'Resume', description: 'Creators can apply again.' });
  if (can(P.campaignUpdate) && (c.status === 'live' || c.status === 'paused'))
    actions.push({ status: 'completed', label: 'Close', description: 'Stops new applications. Execution continues for selected creators.' });
  if (can(P.campaignUpdate) && (c.status === 'draft' || c.status === 'pending_review'))
    actions.push({ status: 'cancelled', label: 'Cancel', description: 'The brand is notified. This cannot be undone.', destructive: true });

  const icon = (a: Action) =>
    a.status === 'live' ? (a.label === 'Publish' ? <Rocket /> : <CirclePlay />) : a.status === 'paused' ? <CirclePause /> : <CircleStop />;

  const pending = approvals.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        backHref={routes.campaigns}
        title={c.title}
        subtitle={
          <Link href={routes.brand(c.brand.id)} className="hover:underline">
            {c.brand.name}
          </Link>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {can(P.auditRead) ? (
              <Link href={routes.auditFor('campaign', c.id)} className={pillButtonClass({ size: 'md', variant: 'secondary' })}>
                <ScrollText className="mr-1.5 size-4" /> Audit
              </Link>
            ) : null}
            {actions.map((a) => (
              <PillButton key={a.label} size="md" variant={a.destructive ? 'danger' : a.label === 'Publish' ? 'ink' : 'secondary'} trailingIcon={icon(a)} onClick={() => setAction(a)}>
                {a.label}
              </PillButton>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <GlassCard padding="none" radius="xl" className="overflow-hidden">
          <div className="relative aspect-[16/6] w-full">
            <ImageWithFallback src={c.coverUrl} fallback={categoryCover(c.criteria.category ?? c.brand.category)} alt="" fill />
            <div className="absolute left-4 top-4 flex gap-2">
              <TypeBadge type={c.type} />
              <StatusChip status={c.status} size="sm" />
            </div>
          </div>
          <div className="space-y-5 p-5">
            <KeyValueGrid>
              <KeyValue label={c.type === 'paid' ? 'Budget / creator' : 'Product value'} value={formatPaise(c.type === 'paid' ? c.budgetPaise : c.productValuePaise)} />
              <KeyValue label="Slots" value={`${c.slotsFilled} of ${c.slots} filled`} />
              <KeyValue label="Applicants" value={formatCount(c.applicantsCount)} />
              <KeyValue label="Deadline" value={`${formatDate(c.deadline)}${days !== null ? ` · ${days < 0 ? 'passed' : `${days}d left`}` : ''}`} />
              <KeyValue label="Content" value={<span className="capitalize">{c.contentType}</span>} />
              <KeyValue label="Credit cost" value={`${c.creditCost} credits`} />
              <KeyValue label="Created" value={formatDate(c.createdAt)} />
              <KeyValue label="Published" value={c.publishedAt ? formatDate(c.publishedAt) : '—'} />
            </KeyValueGrid>
            <div>
              <p className="mb-1 text-caption text-on-surface-variant">Deliverables</p>
              <ul className="flex flex-wrap gap-2">
                {c.deliverables.map((d) => (
                  <li key={d} className="rounded-pill bg-chip px-3 py-1 text-label text-on-surface">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-caption text-on-surface-variant">Guidelines</p>
              <p className="whitespace-pre-line text-body text-on-surface">{c.guidelines}</p>
            </div>
          </div>
        </GlassCard>

        <div className="space-y-5">
          <GlassCard title="Creator criteria">
            <KeyValueGrid className="md:grid-cols-2">
              <KeyValue label="Category" value={<span className="capitalize">{c.criteria.category ?? 'Any'}</span>} />
              <KeyValue label="Tiers" value={<span className="capitalize">{c.criteria.tiers.join(', ') || 'Any'}</span>} />
              <KeyValue label="Languages" value={c.criteria.languages.join(', ').toUpperCase() || 'Any'} />
              <KeyValue label="Locations" value={c.criteria.locations.join(', ') || 'Pan-India'} />
              <KeyValue label="Min engagement" value={c.criteria.minEngagement ? formatPercent(c.criteria.minEngagement) : 'Any'} />
              <KeyValue label="Min followers" value={c.criteria.minFollowers ? formatCount(c.criteria.minFollowers) : 'Any'} />
            </KeyValueGrid>
          </GlassCard>
          {can(P.applicationRead) || can(P.applicationDecide) ? (
            <GlassCard
              title="Awaiting decision"
              description={`${formatCount(approvals.data?.meta.total ?? 0)} delegated applications`}
              actions={
                can(P.applicationDecide) ? (
                  <Link href={`${routes.approvals}?campaignId=${encodeURIComponent(c.id)}`} className="inline-flex items-center gap-1 text-label text-accent-text hover:underline">
                    <CheckCheck className="size-4" /> Review
                  </Link>
                ) : null
              }
            >
              {pending.length ? (
                <ul className="divide-y divide-outline/60">
                  {pending.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 py-2.5">
                      <Avatar src={a.creator?.avatarUrl} name={a.creator?.name} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-label text-on-surface">{a.creator?.name ?? 'Creator'}</p>
                        <p className="truncate text-caption text-on-surface-variant">
                          {formatCount(a.creator?.followers)} · {formatPercent(a.creator?.engagementRate)} ER
                        </p>
                      </div>
                      {a.creator ? <TrustBadge score={a.creator.trustScore} band={a.creator.trustBand} showLabel={false} /> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact image="emptyApplicants" title="No pending applications" />
              )}
            </GlassCard>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={!!action}
        onOpenChange={(o) => {
          if (!o) setAction(null);
        }}
        title={action ? `${action.label} campaign?` : ''}
        description={action?.description}
        confirmLabel={action?.label}
        destructive={action?.destructive}
        loading={update.isPending}
        onConfirm={() => {
          if (!action) return;
          update.mutate(
            { id: c.id, body: { status: action.status } },
            {
              onSuccess: () => {
                toast.success(`Campaign ${action.label.toLowerCase()}${action.label.endsWith('e') ? 'd' : 'ed'}`);
                setAction(null);
                void campaign.refetch();
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          );
        }}
      />
    </div>
  );
}

export default function CampaignViewPage() {
  return (
    <RequirePermission permission={P.campaignRead}>
      <CampaignView />
    </RequirePermission>
  );
}
