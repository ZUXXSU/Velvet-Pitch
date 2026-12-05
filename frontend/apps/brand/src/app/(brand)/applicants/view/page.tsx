'use client';

import { useApplication, useBlockCreator, useCreatorReviews } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  Banner,
  VelvetAreaChart,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  MediaCard,
  PageHeader,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  StatPill,
  StatusChip,
  TrustBadge,
  categoryCover,
  formatCount,
  formatDate,
  formatDateTime,
  formatPaise,
  formatPercent,
  titleCase,
  toast,
  pillButtonClass,
} from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { Ban, Bookmark, Briefcase, Crown, Flag, ExternalLink, Eye, Heart, Languages, MapPin, MessageCircle, Share2, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CreatorMetrics } from '@/features/applicants/applicant-card';
import { DecisionActions } from '@/features/applicants/decision-actions';
import { ReportSheet } from '@/features/trust/report-sheet';
import { ReviewPanel } from '@/features/trust/review-panel';
import { ReviewsList } from '@/features/trust/reviews-list';
import { AudienceQualityCard } from '@/features/trustsafety/audience-quality-card';
import { ApplicationEscrowCard } from '@/features/trustsafety/escrow-views';
import { errorMessage } from '@/lib/errors';
import { tierLabel } from '@/lib/labels';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

export default function ApplicantDetailPage() {
  const id = useIdParam();
  const router = useRouter();
  const app = useApplication(id);
  const block = useBlockCreator();
  const [blockOpen, setBlockOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  if (!id) {
    return (
      <GlassCard>
        <EmptyState image="emptySearch" title="Applicant not found" description="This link is missing an applicant id." />
      </GlassCard>
    );
  }

  if (app.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="aspect-[3/1] w-full rounded-card-xl" />
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </div>
    );
  }

  if (app.isError || !app.data) {
    return (
      <GlassCard>
        <ErrorState title="Couldn’t load this applicant" error={app.error} onRetry={() => void app.refetch()} />
      </GlassCard>
    );
  }

  const a = app.data;
  const c = a.creator;
  const m = a.metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        title={c?.name ?? 'Applicant'}
        subtitle={a.campaign.title}
        onBack={() => (window.history.length > 1 ? router.back() : router.push(routes.applicants))}
        actions={
          c ? (
            <ActionMenu
              items={[
                { key: 'profile', label: 'View full profile', icon: <UserRound />, onSelect: () => router.push(routes.creatorPublic(c.handle)) },
                { key: 'campaign', label: 'Open campaign', icon: <Briefcase />, onSelect: () => router.push(routes.campaign(a.campaign.id)) },
                { key: 'drafts', label: 'Content drafts', icon: <Eye />, onSelect: () => router.push(routes.applicantDrafts(a.id)) },
                { key: 'messages', label: 'Messages', icon: <MessageCircle />, onSelect: () => router.push(routes.messages) },
                { key: 'report', label: 'Report creator', icon: <Flag />, destructive: true, onSelect: () => setReportOpen(true) },
                { key: 'block', label: 'Block creator', icon: <Ban />, destructive: true, onSelect: () => setBlockOpen(true) },
              ]}
            />
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <GlassCard padding="none" radius="xl" className="overflow-hidden">
            <div className="relative aspect-[3/1] w-full bg-surface-muted">
              <ImageWithFallback src={c?.coverUrl} fallback={images.coverCreatorDefault} alt="" fill priority />
              <div className="absolute inset-0 bg-linear-to-t from-black/40 to-transparent" />
            </div>
            <div className="px-5 pb-6 md:px-7">
              <div className="-mt-12 flex flex-wrap items-end gap-4">
                <Avatar src={c?.avatarUrl} name={c?.name} size={96} ring />
                <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2 pb-1">
                  {c ? (
                    <Link href={routes.creatorPublic(c.handle)} className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                      <UserRound className="size-4" /> View full profile
                    </Link>
                  ) : null}
                  <DecisionActions application={a} size="lg" />
                </div>
              </div>
              <div className="mt-4">
                <h2 className="flex min-w-0 flex-wrap items-center gap-2 break-words text-h1 text-on-surface">
                  {c?.name ?? 'Creator'}
                  {c?.premium ? <Crown aria-label="Premium creator" className="size-5 text-warning" /> : null}
                </h2>
                {c ? (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-body text-on-surface-variant">
                    <span>@{c.handle.replace(/^@/, '')}</span>
                    <span aria-hidden>·</span>
                    <MapPin className="size-4" />
                    <span>{[c.city, c.state].filter(Boolean).join(', ')}</span>
                  </p>
                ) : null}
              </div>
              {c ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <TrustBadge score={c.trustScore} band={c.trustBand} />
                  <StatusChip status={a.status} />
                  <span className="inline-flex h-6 items-center rounded-pill bg-chip px-2.5 text-[11px] font-semibold text-on-surface">{tierLabel(c.tier)}</span>
                  <span className="inline-flex h-6 items-center rounded-pill bg-surface-muted px-2.5 text-[11px] font-medium capitalize text-on-surface-variant">
                    {c.category}
                  </span>
                  <span className="inline-flex h-6 items-center gap-1 rounded-pill bg-surface-muted px-2.5 text-[11px] text-on-surface-variant">
                    <Languages className="size-3" />
                    {c.languages.join(', ') || '—'}
                  </span>
                  <span className="inline-flex h-6 items-center rounded-pill bg-surface-muted px-2.5 text-[11px] text-on-surface-variant">
                    {c.yearsExperience} yr{c.yearsExperience === 1 ? '' : 's'} creating
                  </span>
                </div>
              ) : null}

              <Banner tone="locked" title="Contact info is protected" className="mt-5">
                Velvet Pitch never shares creator email or phone. Coordinate through Velvet Pitch.
              </Banner>

              {c ? <CreatorMetrics creator={c} className="mt-5" /> : null}
            </div>
          </GlassCard>

          {m ? (
            <GlassCard title="Post performance" description={`Updated ${formatDateTime(m.capturedAt)}`}>
              <div className="mb-4 flex flex-wrap gap-2">
                <StatPill variant="solid" icon={<Eye />} value={formatCount(m.views)} label="views" />
                <StatPill variant="solid" icon={<Heart />} value={formatCount(m.likes)} label="likes" />
                <StatPill variant="solid" icon={<MessageCircle />} value={formatCount(m.comments)} label="comments" />
                {m.shares !== undefined ? <StatPill variant="solid" icon={<Share2 />} value={formatCount(m.shares)} label="shares" /> : null}
                {m.saves !== undefined ? <StatPill variant="solid" icon={<Bookmark />} value={formatCount(m.saves)} label="saves" /> : null}
                <StatPill variant="ink" value={formatPercent(m.engagementRate)} label="engagement rate" />
              </div>
              <VelvetAreaChart
                data={(m.daily ?? []).map((d) => ({ date: formatDate(d.date, { short: true }), views: d.views }))}
                xKey="date"
                series={[{ key: 'views', label: 'Views' }]}
                height={220}
                emptyLabel="Daily views appear after the first sync."
              />
              {a.liveLink ? (
                <a
                  href={a.liveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-label font-semibold text-accent-text hover:underline"
                >
                  View live post <ExternalLink className="size-4" />
                </a>
              ) : null}
            </GlassCard>
          ) : null}

          {c?.portfolio && c.portfolio.length > 0 ? (
            <section>
              <SectionTitle title="Portfolio" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {[...c.portfolio]
                  .sort((x, y) => x.position - y.position)
                  .map((p) => (
                    <a key={p.id} href={p.link} target="_blank" rel="noopener noreferrer" className="block">
                      <MediaCard
                        image={p.coverUrl}
                        fallback={categoryCover(c.category)}
                        alt={p.title}
                        aspect="portrait"
                        views={p.views ?? null}
                        stats={p.likes !== undefined ? [{ icon: <Heart />, value: p.likes, label: 'likes' }] : undefined}
                        title={<span className="text-label">{p.title}</span>}
                        subtitle={`${p.brandName} · ${titleCase(p.type)}`}
                      />
                    </a>
                  ))}
              </div>
            </section>
          ) : null}
        </div>

        <div className="space-y-6">
          <GlassCard title="Applied for">
            <Link href={routes.campaign(a.campaign.id)} className="flex items-center gap-3 rounded-[20px] p-1 transition-colors hover:bg-surface-muted">
              <span className="relative size-16 shrink-0 overflow-hidden rounded-[18px] bg-surface-muted">
                <ImageWithFallback src={a.campaign.coverUrl} fallback={categoryCover(a.campaign.brand.category)} alt="" fill />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-title text-on-surface">{a.campaign.title}</span>
                <span className="block text-caption text-on-surface-variant">Deadline {formatDate(a.campaign.deadline)}</span>
              </span>
              <StatusChip status={a.status} />
            </Link>
            {a.note ? (
              <div className="mt-4 rounded-[20px] bg-surface-muted p-4">
                <p className="mb-1 text-caption font-semibold uppercase tracking-wide text-on-surface-variant">Creator’s note</p>
                <p className="whitespace-pre-line text-body text-on-surface">{a.note}</p>
              </div>
            ) : null}
            {a.reason ? (
              <p className="mt-3 text-caption text-on-surface-variant">
                Decision note: <span className="text-on-surface">{a.reason}</span>
              </p>
            ) : null}
          </GlassCard>

          <ApplicationEscrowCard applicationId={a.id} hired={!['applied', 'under_review', 'rejected', 'withdrawn'].includes(a.status)} detailHref={routes.protectionDetail} />
          {c ? <AudienceQualityCard creatorId={c.id} /> : null}
          {a.payout ? (
            <GlassCard title="Payout">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-h2 tabular text-on-surface">{formatPaise(a.payout.amountPaise)}</p>
                <StatusChip status={a.payout.status} size="md" />
              </div>
              <p className="mt-2 text-caption text-on-surface-variant">
                {a.payout.paidAt
                  ? `Paid ${formatDate(a.payout.paidAt)}${a.payout.utr ? ` · UTR ${a.payout.utr}` : ''}`
                  : a.payout.expectedAt
                    ? `Expected ${formatDate(a.payout.expectedAt)}`
                    : 'Scheduled after content verification'}
              </p>
            </GlassCard>
          ) : null}

          <GlassCard title="Timeline">
            {a.timeline.length === 0 ? (
              <p className="text-caption text-on-surface-variant">No activity yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l-2 border-outline pl-5">
                {[...a.timeline]
                  .sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime())
                  .map((ev, i) => (
                    <li key={`${ev.event}-${ev.at}-${i}`} className="relative">
                      <span aria-hidden className="absolute -left-[27px] top-1 size-3 rounded-full bg-accent ring-4 ring-surface-solid" />
                      <p className="text-label text-on-surface">{titleCase(ev.event)}</p>
                      <p className="text-caption text-on-surface-variant">
                        {formatDateTime(ev.at)}
                        {ev.actor ? ` · ${ev.actor}` : ''}
                      </p>
                    </li>
                  ))}
              </ol>
            )}
          </GlassCard>
          {a.status === 'completed' ? <ReviewPanel side="brand" applicationId={a.id} counterpart={c?.name ?? 'the creator'} /> : null}
          {c ? <CreatorReviews creatorId={c.id} /> : null}
        </div>
      </div>

      {c ? <ReportSheet open={reportOpen} onOpenChange={setReportOpen} targetType="creator" targetId={c.id} targetName={c.name} /> : null}
      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={`Block ${c?.name ?? 'this creator'}?`}
        description="They won’t be able to apply to your future campaigns. You can unblock them in Settings."
        confirmLabel="Block creator"
        destructive
        loading={block.isPending}
        onConfirm={() => {
          if (!c) return;
          block.mutate(c.id, {
            onSuccess: () => {
              toast.success('Creator blocked');
              setBlockOpen(false);
            },
            onError: (e) => toast.error(errorMessage(e)),
          });
        }}
      />
    </div>
  );
}

function CreatorReviews({ creatorId }: { creatorId: string }) {
  const q = useCreatorReviews(creatorId);
  return (
    <section aria-label="Creator reviews" className="space-y-3">
      <h2 className="text-title text-on-surface">Reviews from brands</h2>
      <ReviewsList query={q} />
    </section>
  );
}
