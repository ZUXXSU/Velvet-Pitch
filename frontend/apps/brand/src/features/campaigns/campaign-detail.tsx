'use client';

import {
  useApplications,
  useBulkDecide,
  useCampaign,
  useCampaignAction,
  useCampaignPosts,
  useLookups,
  type ApplicationDecision,
  type ApplicationStatus,
  type Campaign,
  type CampaignPost,
} from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  VelvetAreaChart,
  CircleIconButton,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FilterChips,
  GlassCard,
  MediaCard,
  PageHeader,
  Pagination,
  PillButton,
  SectionTitle,
  SegmentedPills,
  SkeletonCard,
  SkeletonGrid,
  StatTile,
  StatusChip,
  TypeBadge,
  categoryCover,
  daysUntil,
  formatCount,
  formatDate,
  formatPaise,
  formatPercent,
  formatRelative,
  pillButtonClass,
  titleCase,
  toast,
} from '@velvet/ui';
import {
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Heart,
  IndianRupee,
  MessageCircle,
  Pause,
  Play,
  Rocket,
  ShieldCheck,
  Columns3,
  Star,
  Check,
  Users,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCampaignTools } from '@/features/brand-tools/campaign-tools';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { ApplicantCard } from '@/features/applicants/applicant-card';
import { DecisionActions, canDecide } from '@/features/applicants/decision-actions';
import { ExportSheet, campaignExportFields } from '@/features/shared/export-sheet';
import { errorMessage } from '@/lib/errors';
import { applicationStatusOptions, tierLabel } from '@/lib/labels';
import { ReportButton } from '@/features/trust/report-sheet';
import { routes } from '@/lib/routes';
import { DelegationSheet } from './delegation-sheet';

const tabValues = ['overview', 'applicants', 'posts'] as const;
type Tab = (typeof tabValues)[number];
const APPLICANTS_PAGE_SIZE = 12;

function Overview({ campaign }: { campaign: Campaign }) {
  const lookups = useLookups();
  const days = daysUntil(campaign.deadline);
  const value = campaign.type === 'paid' ? campaign.budgetPaise : campaign.productValuePaise;
  const categoryLabel =
    lookups.data?.categories.find((c) => c.key === campaign.criteria.category)?.label ??
    (campaign.criteria.category ? titleCase(campaign.criteria.category) : null);
  const languageLabels = campaign.criteria.languages.map(
    (code) => lookups.data?.languages.find((l) => l.code === code)?.label ?? code,
  );

  const criteriaChips: string[] = [
    ...(categoryLabel ? [categoryLabel] : []),
    ...campaign.criteria.tiers.map(tierLabel),
    ...languageLabels,
    ...campaign.criteria.locations,
    ...(campaign.criteria.minEngagement ? [`≥ ${formatPercent(campaign.criteria.minEngagement)} engagement`] : []),
    ...(campaign.criteria.minFollowers ? [`≥ ${formatCount(campaign.criteria.minFollowers)} followers`] : []),
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
        <MediaCard
          image={campaign.coverUrl}
          fallback={categoryCover(campaign.criteria.category ?? campaign.brand.category)}
          alt={campaign.title}
          live={campaign.status === 'live'}
          priority
          topLeft={
            <>
              <TypeBadge type={campaign.type} />
              <StatusChip status={campaign.status} className="bg-surface-solid/80 backdrop-blur" />
            </>
          }
          title={campaign.title}
          subtitle={`${titleCase(campaign.contentType)} · created ${formatDate(campaign.createdAt)}${
            campaign.publishedAt ? ` · published ${formatDate(campaign.publishedAt)}` : ''
          }`}
        />

        <div className="stagger-in grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile
            icon={<IndianRupee />}
            tone="success"
            label={campaign.type === 'paid' ? 'Budget / creator' : 'Value / creator'}
            value={typeof value === 'number' ? formatPaise(value) : '—'}
          />
          <StatTile icon={<Users />} tone="info" label="Applicants" value={formatCount(campaign.applicantsCount)} />
          <StatTile icon={<UserCheck />} tone="accent" label="Slots filled" value={`${campaign.slotsFilled}/${campaign.slots}`} />
          <StatTile
            icon={<CalendarClock />}
            tone={days !== null && days <= 3 ? 'warning' : 'neutral'}
            label={`Deadline · ${formatDate(campaign.deadline, { short: true })}`}
            value={days === null ? '—' : days < 0 ? 'Closed' : days === 0 ? 'Today' : `${days}d left`}
          />
        </div>

        <GlassCard title="Guidelines">
          <p className="whitespace-pre-line text-body text-on-surface-variant">{campaign.guidelines || 'No guidelines added.'}</p>
        </GlassCard>
      </div>

      <div className="min-w-0 space-y-5">
        <GlassCard title="Deliverables">
          {campaign.deliverables.length === 0 ? (
            <p className="text-body text-on-surface-variant">No deliverables listed.</p>
          ) : (
            <ul className="space-y-2">
              {campaign.deliverables.map((d) => (
                <li key={d} className="flex items-start gap-3 rounded-[18px] bg-surface-muted px-4 py-3">
                  <CheckCircle2 className="mt-0.5 size-[18px] shrink-0 text-success" />
                  <span className="text-body text-on-surface">{d}</span>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        <GlassCard title="Creator criteria">
          {criteriaChips.length === 0 ? (
            <p className="text-body text-on-surface-variant">Open to all creators.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {criteriaChips.map((c) => (
                <span key={c} className="inline-flex h-9 items-center rounded-pill bg-chip px-4 text-label text-on-surface">
                  {c}
                </span>
              ))}
            </div>
          )}
          {campaign.criteria.locations.length === 0 ? (
            <p className="mt-3 text-caption text-on-surface-variant">Locations: anywhere in India</p>
          ) : null}
        </GlassCard>

        <GlassCard title="Cost per application" description="Credits creators spend to apply">
          <p className="text-h1 tabular text-on-surface">{campaign.creditCost}</p>
        </GlassCard>
      </div>
    </div>
  );
}

function ApplicantsTab({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [rejectOpen, setRejectOpen] = useState(false);
  const q = useApplications({ campaignId, status: status ?? undefined, page, pageSize: APPLICANTS_PAGE_SIZE });
  const bulk = useBulkDecide();

  const list = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / APPLICANTS_PAGE_SIZE));
  const selectableIds = useMemo(() => list.filter(canDecide).map((a) => a.id), [list]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id));

  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...new Set([...s, id])] : s.filter((x) => x !== id)));
  const toggleAll = () => setSelected(allSelected ? selected.filter((id) => !selectableIds.includes(id)) : [...new Set([...selected, ...selectableIds])]);

  const runBulk = (action: ApplicationDecision) =>
    bulk.mutate(
      { ids: selected, action },
      {
        onSuccess: (r) => {
          const failed = r.failed.length;
          toast.success(`${r.updated.length} application${r.updated.length === 1 ? '' : 's'} updated`, {
            description: failed ? `${failed} could not be updated.` : undefined,
          });
          setSelected([]);
          setRejectOpen(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <FilterChips<ApplicationStatus>
          wrap={false}
          ariaLabel="Filter by status"
          options={applicationStatusOptions}
          selected={status ? [status] : []}
          onToggle={(s) => {
            setStatus((cur) => (cur === s ? null : s));
            setPage(1);
            setSelected([]);
          }}
        />
        {selectableIds.length > 0 ? (
          <PillButton size="sm" variant="secondary" onClick={toggleAll} trailingIcon={null}>
            {allSelected ? 'Clear selection' : 'Select all on page'}
          </PillButton>
        ) : null}
      </div>

      {q.isPending ? (
        <div className="stagger-in grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonCard key={i} lines={4} />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <div className="card-solid rounded-card-xl">
          <EmptyState
            image="emptyApplicants"
            title={status ? 'No applicants with this status' : 'No applicants yet'}
            description={status ? 'Try another filter.' : 'Creators who match your criteria will appear here as they apply.'}
          />
        </div>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <ApplicantCard
              key={a.id}
              application={a}
              selected={selected.includes(a.id)}
              onSelectedChange={canDecide(a) ? (on) => toggle(a.id, on) : undefined}
              onOpen={() => router.push(routes.applicant(a.id))}
              actions={<DecisionActions application={a} size="md" />}
            />
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <Pagination
          className="glass rounded-pill px-5 py-2"
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={APPLICANTS_PAGE_SIZE}
          onPageChange={(p) => {
            setPage(p);
            setSelected([]);
          }}
        />
      ) : null}

      {selected.length > 0 ? (
        <div className="sticky bottom-28 z-30 lg:bottom-6">
          <div className="mx-auto flex max-w-xl items-center gap-2 glass-ink depth-3 fade-up rounded-pill p-2 pl-5">
            <span className="min-w-0 flex-1 truncate text-label font-semibold">{selected.length} selected</span>
            <CircleIconButton label="Clear selection" icon={<X />} size="md" variant="ghost" className="!text-[var(--glass-on-ink)] hover:!bg-white/15" onClick={() => setSelected([])} />
            <CircleIconButton
              label="Reject selected"
              icon={<XCircle />}
              size="md"
              variant="danger"
              disabled={bulk.isPending}
              onClick={() => setRejectOpen(true)}
            />
            <CircleIconButton
              label="Shortlist selected"
              icon={<Star />}
              size="md"
              variant="solid"
              disabled={bulk.isPending}
              onClick={() => runBulk('shortlist')}
            />
            <PillButton size="md" variant="accent" trailingIcon={<Check />} loading={bulk.isPending} onClick={() => runBulk('approve')}>
              Approve
            </PillButton>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={`Reject ${selected.length} application${selected.length === 1 ? '' : 's'}?`}
        description="Creators are notified. This can’t be undone."
        confirmLabel="Reject all"
        destructive
        loading={bulk.isPending}
        onConfirm={() => runBulk('reject')}
      />
    </div>
  );
}

function PostsTab({ campaignId, campaign }: { campaignId: string; campaign: Campaign }) {
  const [page, setPage] = useState(1);
  const [leaving, setLeaving] = useState<CampaignPost | null>(null);
  const q = useCampaignPosts(campaignId, { page, pageSize: 12 });
  const posts = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 12));
  const trend = posts.find((p) => p.metrics?.daily && p.metrics.daily.length > 1);

  const totals = posts.reduce(
    (acc, p) => ({
      views: acc.views + (p.metrics?.views ?? 0),
      likes: acc.likes + (p.metrics?.likes ?? 0),
      comments: acc.comments + (p.metrics?.comments ?? 0),
    }),
    { views: 0, likes: 0, comments: 0 },
  );

  if (q.isPending) return <SkeletonGrid count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (posts.length === 0) {
    return (
      <div className="card-solid rounded-card-xl">
        <EmptyState
          image="emptyApplications"
          title="No live posts yet"
          description="Creators’ posts appear here once their content is submitted and verified."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <StatTile tone="info" label="Views (this page)" value={formatCount(totals.views)} />
        <StatTile tone="accent" label="Likes" value={formatCount(totals.likes)} />
        <StatTile tone="barter" label="Comments" value={formatCount(totals.comments)} />
      </div>

      {trend?.metrics?.daily ? (
        <GlassCard title="Daily views" description={`${trend.creatorName} · @${trend.creatorHandle.replace(/^@/, '')}`}>
          <VelvetAreaChart
            data={trend.metrics.daily.map((d) => ({ date: formatDate(d.date, { short: true }), views: d.views }))}
            xKey="date"
            series={[{ key: 'views', label: 'Views' }]}
            height={220}
          />
        </GlassCard>
      ) : null}

      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {posts.map((p) => (
          <MediaCard
            key={p.id}
            image={p.creatorCoverUrl ?? null}
            fallback={categoryCover(p.creatorCategory ?? campaign.criteria.category)}
            alt={`${p.creatorName}'s post`}
            aspect="portrait"
            views={p.metrics?.views ?? null}
            live={p.status === 'tracking'}
            stats={[
              { icon: <Heart />, value: p.metrics?.likes ?? 0, label: 'likes' },
              { icon: <MessageCircle />, value: p.metrics?.comments ?? 0, label: 'comments' },
              ...(typeof p.metrics?.saves === 'number' ? [{ icon: <Bookmark />, value: p.metrics.saves, label: 'saves' }] : []),
            ]}
            onClick={() => setLeaving(p)}
          >
            <div className="mt-1 flex min-w-0 items-center gap-3">
              <Avatar src={p.creatorAvatarUrl} name={p.creatorName} size={44} />
              <div className="min-w-0">
                <p className="truncate text-title text-on-surface">{p.creatorName}</p>
                <p className="truncate text-caption text-on-surface-variant">@{p.creatorHandle.replace(/^@/, '')}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-caption text-on-surface-variant">
              <span>
                {p.metrics ? `${formatPercent(p.metrics.engagementRate)} engagement` : 'Metrics syncing'}
                {p.metrics?.capturedAt ? ` · updated ${formatRelative(p.metrics.capturedAt)}` : ''}
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                Open <ExternalLink className="size-3.5" />
              </span>
            </div>
          </MediaCard>
        ))}
      </div>

      {totalPages > 1 ? (
        <Pagination className="glass rounded-pill px-5 py-2" page={page} totalPages={totalPages} total={total} pageSize={12} onPageChange={setPage} />
      ) : null}

      <Dialog
        open={!!leaving}
        onOpenChange={(o) => !o && setLeaving(null)}
        title="You’re leaving Velvet Pitch"
        description="This opens the creator’s post on an external site."
        size="sm"
        footer={
          <div className="flex gap-3">
            <PillButton variant="secondary" size="md" trailingIcon={null} className="flex-1" onClick={() => setLeaving(null)}>
              Stay
            </PillButton>
            {leaving ? (
              <a
                href={leaving.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setLeaving(null)}
                className={pillButtonClass({ variant: 'ink', size: 'md', className: 'flex-1' })}
              >
                Open post <ExternalLink className="size-4" />
              </a>
            ) : null}
          </div>
        }
      >
        <p className="break-all rounded-[18px] bg-surface-muted px-4 py-3 text-caption text-on-surface-variant">{leaving?.url}</p>
        {leaving ? (
          <div className="mt-3 flex items-center justify-end gap-2 text-caption text-on-surface-variant">
            Something wrong with this post?
            <ReportButton targetType="content" targetId={leaving.id} targetName="this post" size="sm" />
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

export function CampaignDetail({ id }: { id: string }) {
  const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(tabValues).withDefault('overview'));
  const q = useCampaign(id);
  const tools = useCampaignTools({ id, title: q.data?.title ?? '' });
  const action = useCampaignAction();
  const [exportOpen, setExportOpen] = useState(false);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);

  const run = (a: 'publish' | 'pause' | 'resume' | 'close') =>
    action.mutate(
      { id, action: a },
      {
        onSuccess: () => {
          toast.success(
            a === 'publish' ? 'Campaign submitted for publishing' : a === 'pause' ? 'Campaign paused' : a === 'resume' ? 'Campaign resumed' : 'Campaign closed',
          );
          setCloseOpen(false);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  if (q.isPending) {
    return (
      <div className="space-y-5">
        <SkeletonCard className="h-16" lines={1} />
        <SkeletonGrid count={3} />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="space-y-5">
        <PageHeader backHref={routes.campaigns} title="Campaign" />
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        <div className="flex justify-center">
          <Link href={routes.campaigns} className={pillButtonClass({ variant: 'secondary', size: 'md' })}>
            Back to campaigns
          </Link>
        </div>
      </div>
    );
  }

  const c = q.data;
  const menu = [
    ...tools.items,
    { key: 'board', label: 'Shortlist board', icon: <Columns3 />, onSelect: () => window.location.assign(routes.campaignBoard(c.id)) },
    { key: 'delegate', label: 'Delegate approvals', icon: <ShieldCheck />, onSelect: () => setDelegateOpen(true) },
    ...(c.status === 'draft' ? [{ key: 'publish', label: 'Publish campaign', icon: <Rocket />, onSelect: () => run('publish') }] : []),
    ...(c.status === 'live' ? [{ key: 'pause', label: 'Pause campaign', icon: <Pause />, onSelect: () => run('pause') }] : []),
    ...(c.status === 'paused' ? [{ key: 'resume', label: 'Resume campaign', icon: <Play />, onSelect: () => run('resume') }] : []),
    ...(c.status !== 'completed' && c.status !== 'cancelled'
      ? [{ key: 'close', label: 'Close campaign', icon: <XCircle />, destructive: true, onSelect: () => setCloseOpen(true) }]
      : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        backHref={routes.campaigns}
        title={c.title}
        subtitle={`${titleCase(c.status)} · ${c.applicantsCount} applicant${c.applicantsCount === 1 ? '' : 's'}`}
        actions={
          <>
            <CircleIconButton label="Export campaign data" icon={<Download />} onClick={() => setExportOpen(true)} />
            <ActionMenu items={menu} label="Campaign actions" />
            {tools.dialog}
          </>
        }
      />

      {c.status === 'draft' ? (
        <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-body text-on-surface">This campaign is a draft. Publish it to start receiving applications.</p>
          <PillButton size="md" trailingIcon={<Rocket />} loading={action.isPending} onClick={() => run('publish')}>
            Publish
          </PillButton>
        </GlassCard>
      ) : null}

      <SegmentedPills<Tab>
        ariaLabel="Campaign sections"
        value={tab}
        onChange={(t) => void setTab(t === 'overview' ? null : t)}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'applicants', label: 'Applicants', count: c.applicantsCount },
          { value: 'posts', label: 'Live posts' },
        ]}
      />

      {tab === 'overview' ? <Overview campaign={c} /> : null}
      {tab === 'applicants' ? (
        <>
          <SectionTitle title="Applicants" className="mt-2" />
          <ApplicantsTab campaignId={id} />
        </>
      ) : null}
      {tab === 'posts' ? <PostsTab campaignId={id} campaign={c} /> : null}

      <ExportSheet
        open={exportOpen}
        onOpenChange={setExportOpen}
        scope="brand_campaign"
        title="Export campaign data"
        fields={campaignExportFields}
        filters={{ campaignId: id }}
      />
      <DelegationSheet campaignId={id} open={delegateOpen} onOpenChange={setDelegateOpen} />
      <ConfirmDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        title="Close this campaign?"
        description="No new applications will be accepted. Approved creators can still complete their deliverables."
        confirmLabel="Close campaign"
        destructive
        loading={action.isPending}
        onConfirm={() => run('close')}
      />
    </div>
  );
}
