'use client';

import { useApplicationActions, useApplicationMetrics, useCreatorApplication, type Application } from '@velvet/api-client';
import {
  ConfirmDialog,
  DrawCheck,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  PillInput,
  PillTextarea,
  SectionTitle,
  SkeletonCard,
  SparkleBurst,
  StatTile,
  StatusChip,
  VelvetAreaChart,
  formatCount,
  formatDate,
  formatDateTime,
  formatPaise,
  formatPercent,
  toast,
} from '@velvet/ui';
import { ExternalLink, Eye, Heart, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { applicationStatusOptions } from '@/lib/labels';
import { ReviewPanel } from '@/features/trust/review-panel';
import { routes } from '@/lib/routes';

const steps = ['applied', 'shortlisted', 'content_submitted', 'live', 'completed'] as const;
const canSubmit = new Set(['shortlisted']);
const canWithdraw = new Set(['applied', 'under_review', 'shortlisted']);
const tracked = new Set(['content_submitted', 'live', 'completed']);

export function stepIndex(status: Application['status']): number {
  if (status === 'under_review') return 0;
  return steps.indexOf(status as (typeof steps)[number]);
}

function Progress({ status }: { status: Application['status'] }) {
  const at = stepIndex(status);
  return (
    <ol aria-label="Progress" className="grid grid-cols-5 gap-2">
      {steps.map((s, i) => {
        const done = at >= i;
        return (
          <li key={s} aria-current={at === i ? 'step' : undefined} className="space-y-1.5">
            <span className={`block h-1.5 rounded-pill transition-colors duration-500 ${done ? 'bg-gradient-primary' : 'bg-surface-muted'}`} />
            <span className={`block truncate text-caption ${done ? 'text-on-surface' : 'text-on-surface-variant'}`}>
              {applicationStatusOptions.find((o) => o.value === s)?.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function ApplicationView({ id }: { id: string | null }) {
  const query = useCreatorApplication(id);
  const a = query.data;
  const metrics = useApplicationMetrics(id, !!a && tracked.has(a.status));
  const { submit, withdraw } = useApplicationActions();
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [burst, setBurst] = useState(0);

  if (!id) return <EmptyState image="emptySearch" title="Application not found" />;
  if (query.isPending) return <SkeletonCard lines={6} />;
  if (query.isError || !a) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const m = metrics.data ?? a.metrics ?? null;
  const label = applicationStatusOptions.find((o) => o.value === a.status)?.label ?? a.status;

  const onSubmit = () => {
    if (!/^https?:\/\/\S+\.\S+/.test(url.trim())) return setUrlError('Paste the full link to your live post');
    setUrlError(null);
    submit.mutate(
      { id: a.id, url: url.trim(), caption: caption.trim() || undefined },
      {
        onSuccess: () => {
          setBurst((n) => n + 1);
          toast.success('Content submitted');
        },
        onError: (e) => setUrlError(errorMessage(e)),
      },
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader align="start" backHref={routes.creator.applications} title={a.campaign.title} subtitle={`${a.campaign.brand.name} · applied ${formatDate(a.appliedAt)}`} actions={<StatusChip status={a.status} label={label} size="md" />} />

      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
        {a.status === 'rejected' || a.status === 'withdrawn' ? (
          <p className="text-body text-on-surface-variant">{a.reason ?? `This application was ${label.toLowerCase()}.`}</p>
        ) : (
          <Progress status={a.status} />
        )}
        {a.payout ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-success-soft/60 p-4">
            <span className="text-label text-on-surface">Payout {a.payout.status.replace('_', ' ')}</span>
            <span className="text-title tabular text-on-surface">{formatPaise(a.payout.amountPaise)}</span>
          </div>
        ) : null}
      </GlassCard>

      {['shortlisted', 'content_submitted', 'live', 'completed'].includes(a.status) ? (
        <div className="fade-up flex flex-wrap gap-2">
          <a href={routes.creator.drafts(a.id)} className="glass-strong press rounded-pill px-4 py-2 text-label text-on-surface">Content drafts</a>
          <a href={routes.creator.messages} className="glass-strong press inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-label text-on-surface"><MessageCircle className="size-4" aria-hidden /> Message brand</a>
        </div>
      ) : null}

      {canSubmit.has(a.status) ? (
        <GlassCard radius="xl" padding="lg" className="fade-up relative space-y-4">
          <SectionTitle title="Submit your content" />
          <PillInput label="Post link" placeholder="https://instagram.com/p/…" value={url} error={urlError} onChange={(e) => setUrl(e.target.value)} />
          <PillTextarea label="Caption" rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} />
          <div className="relative flex justify-end">
            <SparkleBurst trigger={burst} />
            <PillButton loading={submit.isPending} onClick={onSubmit}>
              Submit for tracking
            </PillButton>
          </div>
        </GlassCard>
      ) : null}

      {tracked.has(a.status) ? (
        <section aria-label="Post tracking" className="fade-up space-y-3">
          <SectionTitle
            title="Post tracking"
            action={
              a.liveLink ? (
                <a href={a.liveLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-label font-semibold text-accent-text">
                  View post <ExternalLink className="size-4" />
                </a>
              ) : undefined
            }
          />
          {m ? (
            <>
              <div className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-4">
                <StatTile icon={<Eye />} label="Views" value={formatCount(m.views)} />
                <StatTile icon={<Heart />} label="Likes" value={formatCount(m.likes)} />
                <StatTile icon={<MessageCircle />} label="Comments" value={formatCount(m.comments)} />
                <StatTile icon={<Share2 />} label="Engagement" value={formatPercent(m.engagementRate)} />
              </div>
              {m.daily?.length ? (
                <GlassCard radius="xl" padding="lg">
                  <VelvetAreaChart data={m.daily} xKey="date" series={[{ key: 'views', label: 'Views' }]} height={220} formatValue={formatCount} />
                </GlassCard>
              ) : null}
              <p className="text-caption text-on-surface-variant">Updated {formatDateTime(m.capturedAt)}</p>
            </>
          ) : metrics.isPending ? (
            <SkeletonCard lines={2} />
          ) : (
            <div className="card-solid rounded-card-xl">
              <EmptyState compact image="emptyApplications" title="Waiting for the first numbers" description="We check your post a few times a day once it is live." />
            </div>
          )}
        </section>
      ) : null}

      {a.status === 'completed' ? <ReviewPanel side="creator" applicationId={a.id} counterpart={a.campaign.brand.name} /> : null}

      {a.timeline.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Timeline" />
          <ol className="stagger-in space-y-3">
            {[...a.timeline].reverse().map((t, i) => (
              <li key={`${t.event}-${t.at}-${i}`} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  {i === 0 ? <DrawCheck size={14} /> : <span className="size-1.5 rounded-full bg-current" />}
                </span>
                <span>
                  <span className="block text-label text-on-surface">{t.event.replace(/_/g, ' ')}</span>
                  <span className="block text-caption text-on-surface-variant">{formatDateTime(t.at)}</span>
                </span>
              </li>
            ))}
          </ol>
        </GlassCard>
      ) : null}

      {canWithdraw.has(a.status) ? (
        <div className="flex justify-center">
          <PillButton variant="ghost" size="sm" trailingIcon={null} onClick={() => setConfirm(true)}>
            Withdraw application
          </PillButton>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Withdraw this application?"
        description="Credits used to apply are not refunded."
        confirmLabel="Withdraw"
        destructive
        loading={withdraw.isPending}
        onConfirm={() =>
          withdraw.mutate(a.id, {
            onSuccess: () => {
              setConfirm(false);
              toast.success('Application withdrawn');
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </div>
  );
}
