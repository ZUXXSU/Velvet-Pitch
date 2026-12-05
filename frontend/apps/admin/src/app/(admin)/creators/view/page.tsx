'use client';

import {
  useAdminCreatorDetail,
  useAdminCreatorTrust,
  useOverrideTrust,
  useRevealContactWithNote,
  useUpdateAdminCreator,
  type CreatorAdmin,
  type CreatorAdminDetail,
  type RevealReasonCode,
  type RevealedContact,
} from '@velvet/api-client';
import {
  Avatar,
  Banner,
  Dialog,
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  PageHeader,
  PillButton,
  PillInput,
  PillSelect,
  PillTextarea,
  SkeletonCard,
  StatusChip,
  SwitchRow,
  TrustBadge,
  cn,
  defaultImages,
  formatCount,
  formatDate,
  formatDateTime,
  formatPaise,
  formatPercent,
  formatRelative,
  toast,
} from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { ExternalLink, Eye, EyeOff, Gauge, Lock, ScrollText, ShieldCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { KeyValue, KeyValueGrid } from '@/features/shared/kv';
import { formatDuration, useCountdown } from '@/features/shared/use-countdown';
import { errorMessage } from '@/lib/errors';
import { maskEmailView, maskPhoneView } from '@/lib/mask';
import { kycStatusOptions, labelFor, revealReasons, tierOptions } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

function CreatorView() {
  const id = useIdParam();
  const can = useCan();
  const creator = useAdminCreatorDetail(id);

  if (!id) {
    return (
      <GlassCard>
        <EmptyState image="emptySearch" title="No creator selected" action={<Link href={routes.creators} className="text-accent-text">Back to creators</Link>} />
      </GlassCard>
    );
  }
  if (creator.isPending) {
    return (
      <div className="space-y-4">
        <SkeletonCard media lines={4} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard lines={6} />
          <SkeletonCard lines={6} />
        </div>
      </div>
    );
  }
  if (creator.isError || !creator.data) {
    return (
      <GlassCard>
        <ErrorState error={creator.error} onRetry={() => void creator.refetch()} />
      </GlassCard>
    );
  }
  const c = creator.data;

  return (
    <div className="space-y-5">
      <PageHeader align="start" backHref={routes.creators} title={c.name} subtitle={`@${c.handle.replace(/^@/, '')} · joined ${formatDate(c.createdAt)}`} />

      <GlassCard padding="none" radius="xl" className="overflow-hidden">
        <div className="relative h-36 w-full md:h-44">
          <ImageWithFallback src={c.coverUrl} fallback={defaultImages.creatorCover()} alt="" fill />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        </div>
        <div className="flex flex-col gap-4 p-5 md:flex-row md:items-end">
          <Avatar src={c.avatarUrl} name={c.name} size={96} ring className="-mt-16 md:-mt-20" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 break-words text-h2 text-on-surface">{c.name}</h2>
              {c.premium ? (
                <span className="inline-flex items-center gap-1 rounded-pill bg-warning-soft px-2.5 py-1 text-caption font-semibold text-warning">
                  <Sparkles className="size-3.5" /> Premium
                </span>
              ) : null}
              <TrustBadge score={c.trustScore} band={c.trustBand} />
              <StatusChip status={c.kycStatus} label={`KYC ${labelFor(kycStatusOptions, c.kycStatus).toLowerCase()}`} size="sm" />
              {c.flags.map((f) => (
                <StatusChip key={f} status={f === 'minor' ? 'on_hold' : 'rejected'} label={f.replace(/_/g, ' ')} size="sm" />
              ))}
            </div>
            <p className="mt-1 text-body text-on-surface-variant">
              <span className="capitalize">{c.category}</span> · {labelFor(tierOptions, c.tier)} · {[c.city, c.state].filter(Boolean).join(', ')}
              {c.languages.length ? ` · ${c.languages.join(', ').toUpperCase()}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            {can(P.auditRead) ? (
              <Link href={routes.auditFor('creator', c.id)} className="inline-flex h-12 items-center gap-2 rounded-pill bg-surface-solid px-5 text-label text-on-surface">
                <ScrollText className="size-4" /> Audit
              </Link>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-outline/60 p-5 md:grid-cols-6">
          <Metric label="Followers" value={formatCount(c.followers)} />
          <Metric label="Engagement" value={formatPercent(c.engagementRate)} />
          <Metric label="Avg views" value={formatCount(c.avgViews)} />
          <Metric label="Rate" value={c.ratePaise ? formatPaise(c.ratePaise) : '—'} />
          <Metric label="Collabs" value={formatCount(c.collabs)} />
          <Metric label="Experience" value={`${c.yearsExperience} yrs`} />
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <TrustCard creatorId={c.id} />
          <ApplicationsCard creator={c} />
          <PortfolioCard creator={c} />
        </div>
        <div className="space-y-5">
          <ContactCard creator={c} />
          <GlassCard title="Socials">
            {c.socials.length ? (
              <ul className="divide-y divide-outline/60">
                {c.socials.map((s) => (
                  <li key={s.platform} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-label capitalize text-on-surface">{s.platform}</p>
                      <p className="truncate text-caption text-on-surface-variant">
                        @{s.username} · {formatCount(s.followers)} followers{s.lastSyncedAt ? ` · synced ${formatRelative(s.lastSyncedAt)}` : ''}
                      </p>
                    </div>
                    <StatusChip status={s.status === 'active' ? 'active' : s.status === 'reauth_required' ? 'on_hold' : 'void'} label={s.status.replace(/_/g, ' ')} size="sm" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-on-surface-variant">No social accounts connected.</p>
            )}
          </GlassCard>
          <GlassCard
            title="KYC"
            actions={
              can(P.kycRead) ? (
                <Link href={routes.kycView(c.id)} className="text-label text-accent-text hover:underline">
                  Open KYC
                </Link>
              ) : null
            }
          >
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <StatusChip status={c.kycStatus} label={labelFor(kycStatusOptions, c.kycStatus)} />
                <p className="mt-1 text-caption text-on-surface-variant">Required before the first payout.</p>
              </div>
            </div>
          </GlassCard>
          <ProfileAdminCard creator={c} />
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-caption text-on-surface-variant">{label}</p>
      <p className="text-title tabular text-on-surface">{value}</p>
    </div>
  );
}

function TrustCard({ creatorId }: { creatorId: string }) {
  const can = useCan();
  const trust = useAdminCreatorTrust(creatorId);
  const override = useOverrideTrust();
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState('');
  const [reason, setReason] = useState('');
  const t = trust.data;

  const submit = () => {
    const n = Number(score);
    if (!Number.isFinite(n) || n < 0 || n > 100 || reason.trim().length < 10) return;
    override.mutate(
      { id: creatorId, score: Math.round(n), reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success('Trust score overridden', { description: 'The change is audited and visible in the breakdown.' });
          setOpen(false);
          void trust.refetch();
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <GlassCard
      title="Trust breakdown"
      description={t ? `Confidence ${Math.round((t.confidence ?? 0) * 100)}% · computed ${formatRelative(t.computedAt)}` : 'Authenticity and reliability vs tier peers'}
      actions={
        can(P.trustOverride) && t ? (
          <PillButton
            size="sm"
            variant="secondary"
            trailingIcon={null}
            onClick={() => {
              setScore(String(t.score));
              setReason('');
              setOpen(true);
            }}
          >
            Override
          </PillButton>
        ) : null
      }
    >
      {trust.isPending ? (
        <SkeletonCard lines={5} className="bg-transparent shadow-none" />
      ) : trust.isError || !t ? (
        <ErrorState error={trust.error} onRetry={() => void trust.refetch()} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <span className="flex size-16 items-center justify-center rounded-full bg-primary text-h2 tabular text-on-primary">{Math.round(t.score)}</span>
            <div>
              <TrustBadge score={t.score} band={t.band} />
              {t.caps.length ? <p className="mt-1 text-caption text-danger">Capped: {t.caps.join(', ')}</p> : null}
            </div>
          </div>
          <ul className="space-y-3">
            {t.components.map((comp) => {
              const pct = Math.max(0, Math.min(100, comp.score));
              const peer = Math.max(0, Math.min(100, comp.peerMedian));
              return (
                <li key={comp.key}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="text-label text-on-surface">
                      {comp.label} <span className="text-caption text-on-surface-variant">· weight {Math.round(comp.weight * 100)}%</span>
                    </span>
                    <span className="text-label tabular text-on-surface">{Math.round(comp.score)}</span>
                  </div>
                  <div className="relative h-2.5 rounded-pill bg-surface-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={comp.label}>
                    <div
                      className={cn('h-full rounded-pill', pct >= 65 ? 'bg-success' : pct >= 45 ? 'bg-warning' : 'bg-danger')}
                      style={{ width: `${pct}%` }}
                    />
                    <span className="absolute -top-1 h-4.5 w-0.5 rounded bg-on-surface/60" style={{ left: `${peer}%` }} title={`Peer median ${Math.round(peer)}`} />
                  </div>
                  <p className="mt-1 text-caption text-on-surface-variant">{comp.reason}</p>
                </li>
              );
            })}
          </ul>
          <p className="flex items-center gap-1.5 text-caption text-on-surface-variant">
            <Gauge className="size-3.5" /> Vertical tick shows the tier peer median.
          </p>
        </div>
      )}

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Override trust score"
        description="Overrides are audited and shown to reviewers. Use only with evidence."
        footer={
          <div className="flex w-full gap-2">
            <PillButton variant="secondary" size="md" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </PillButton>
            <PillButton
              size="md"
              className="flex-1"
              loading={override.isPending}
              disabled={!(Number(score) >= 0 && Number(score) <= 100 && score !== '') || reason.trim().length < 10}
              onClick={submit}
            >
              Save override
            </PillButton>
          </div>
        }
      >
        <div className="space-y-4">
          <PillInput label="New score (0–100)" type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
          <PillTextarea
            label="Reason"
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Evidence and context, e.g. verified audience audit #123"
            hint="At least 10 characters."
          />
        </div>
      </Dialog>
    </GlassCard>
  );
}

function ContactCard({ creator }: { creator: CreatorAdminDetail }) {
  const can = useCan();
  const { withStepUp } = useStepUpGate();
  const reveal = useRevealContactWithNote();
  const [open, setOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<RevealReasonCode | ''>('');
  const [note, setNote] = useState('');
  const [revealed, setRevealed] = useState<RevealedContact | null>(null);
  const [totalSec, setTotalSec] = useState(1);
  const remaining = useCountdown(revealed?.expiresAt);

  useEffect(() => {
    if (revealed && remaining === 0) setRevealed(null);
  }, [revealed, remaining]);

  const submit = async () => {
    if (!reasonCode) return;
    try {
      const r = await withStepUp(() => reveal.mutateAsync({ id: creator.id, reasonCode, note: note.trim() || undefined }), {
        title: 'Verify to reveal contact',
        description: 'Revealing personal contact details is logged with your reason and shown to the creator.',
      });
      if (!r) return;
      setTotalSec(Math.max(1, Math.round((Date.parse(r.expiresAt) - Date.now()) / 1000)));
      setRevealed(r);
      setOpen(false);
      setNote('');
      setReasonCode('');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const allowed = can(P.creatorReadContact);

  return (
    <GlassCard
      title="Contact"
      description={revealed ? `Visible for ${formatDuration(remaining)}` : 'Masked by default'}
      actions={
        revealed ? (
          <PillButton size="sm" variant="secondary" trailingIcon={<EyeOff />} onClick={() => setRevealed(null)}>
            Hide
          </PillButton>
        ) : allowed ? (
          <PillButton size="sm" trailingIcon={<Eye />} onClick={() => setOpen(true)}>
            Reveal contact
          </PillButton>
        ) : null
      }
    >
      <KeyValueGrid className="md:grid-cols-2">
        <KeyValue label="Email" value={<span className={cn('break-all font-mono text-label', revealed && 'select-all text-on-surface')}>{revealed?.email ?? (creator.contactRevealed ? maskEmailView(creator.email) : creator.email) ?? '—'}</span>} />
        <KeyValue
          label="WhatsApp"
          value={<span className={cn('break-all font-mono text-label', revealed && 'select-all text-on-surface')}>{revealed?.whatsapp ?? revealed?.phone ?? (creator.contactRevealed ? maskPhoneView(creator.whatsapp) : creator.whatsapp) ?? '—'}</span>}
        />
      </KeyValueGrid>
      {revealed ? (
        <div className="mt-4 h-1.5 overflow-hidden rounded-pill bg-surface-muted">
          <div
            className="h-full rounded-pill bg-accent transition-[width] duration-1000 ease-linear"
            style={{ width: `${Math.min(100, (remaining / totalSec) * 100)}%` }}
          />
        </div>
      ) : null}
      {!allowed ? (
        <p className="mt-3 flex items-center gap-1.5 text-caption text-on-surface-variant">
          <Lock className="size-3.5" /> Requires creator.read_contact
        </p>
      ) : null}
      {creator.contactAccessLog?.length ? (
        <div className="mt-4">
          <p className="mb-1 text-caption font-semibold text-on-surface-variant">Recent access</p>
          <ul className="space-y-1">
            {creator.contactAccessLog.slice(0, 5).map((l, i) => (
              <li key={`${l.at}-${i}`} className="text-caption text-on-surface-variant">
                {formatDateTime(l.at)} · {labelFor(revealReasons, l.reasonCode)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Reveal contact details"
        description="Pick a reason. Access is time-limited, audited and visible to the creator under DPDP."
        footer={
          <div className="flex w-full gap-2">
            <PillButton variant="secondary" size="md" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </PillButton>
            <PillButton size="md" className="flex-1" disabled={!reasonCode} loading={reveal.isPending} onClick={() => void submit()}>
              Verify & reveal
            </PillButton>
          </div>
        }
      >
        <div className="space-y-4">
          <Banner tone="locked">Only reveal when you need to contact the creator for this reason.</Banner>
          <PillSelect
            label="Reason code"
            placeholder="Select a reason"
            options={revealReasons}
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as RevealReasonCode | '')}
          />
          <PillTextarea label="Note (optional)" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ticket or campaign reference" />
        </div>
      </Dialog>
    </GlassCard>
  );
}

function ApplicationsCard({ creator }: { creator: CreatorAdminDetail }) {
  const apps = creator.applications ?? [];
  return (
    <GlassCard title="Applications history" description={`${creator.collabs} completed collaborations`}>
      {apps.length ? (
        <ul className="divide-y divide-outline/60">
          {apps.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Link href={routes.campaign(a.campaign.id)} className="block truncate text-label text-on-surface hover:underline">
                  {a.campaign.title}
                </Link>
                <p className="truncate text-caption text-on-surface-variant">
                  {a.campaign.brand?.name} · applied {formatDate(a.appliedAt)}
                </p>
              </div>
              {a.payout ? <span className="text-caption tabular text-on-surface-variant">{formatPaise(a.payout.amountPaise)}</span> : null}
              <StatusChip status={a.status} size="sm" />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact image="emptyApplications" title="No applications yet" />
      )}
    </GlassCard>
  );
}

function PortfolioCard({ creator }: { creator: CreatorAdmin }) {
  const items = creator.portfolio ?? [];
  return (
    <GlassCard title="Portfolio">
      {items.length ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[...items]
            .sort((a, b) => a.position - b.position)
            .map((p) => (
              <a key={p.id} href={p.link} target="_blank" rel="noopener noreferrer" className="group block">
                <div className="relative aspect-[4/5] overflow-hidden rounded-media bg-surface-muted">
                  <ImageWithFallback src={p.coverUrl} fallback={images.templateMinimal} alt={p.title} fill />
                  <span className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-full bg-surface-solid/80 opacity-0 transition-opacity group-hover:opacity-100">
                    <ExternalLink className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 truncate text-label text-on-surface">{p.title}</p>
                <p className="truncate text-caption text-on-surface-variant">
                  {p.brandName} · {p.views ? `${formatCount(p.views)} views` : p.type}
                </p>
              </a>
            ))}
        </div>
      ) : (
        <EmptyState compact image="emptyPortfolio" title="No portfolio items" />
      )}
    </GlassCard>
  );
}

function ProfileAdminCard({ creator }: { creator: CreatorAdminDetail }) {
  const can = useCan();
  const update = useUpdateAdminCreator();
  const [notes, setNotes] = useState(creator.notes ?? '');
  const editable = can(P.creatorUpdate);

  useEffect(() => setNotes(creator.notes ?? ''), [creator.notes]);

  const save = (body: Record<string, unknown>, msg: string) =>
    update.mutate(
      { id: creator.id, body: body as Partial<CreatorAdmin> },
      { onSuccess: () => toast.success(msg), onError: (e) => toast.error(errorMessage(e)) },
    );

  return (
    <GlassCard title="Internal notes">
      <div className="space-y-4">
        <SwitchRow
          title="Premium creator"
          description="Highlights the creator to brands and in search"
          checked={creator.premium}
          disabled={!editable || update.isPending}
          onCheckedChange={(v) => save({ premium: v }, v ? 'Marked premium' : 'Premium removed')}
        />
        <PillTextarea
          label="Notes (staff only)"
          rows={4}
          maxLength={2000}
          value={notes}
          disabled={!editable}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Context for other staff. Never visible to brands or the creator."
        />
        {editable ? (
          <PillButton size="md" variant="secondary" disabled={notes === (creator.notes ?? '')} loading={update.isPending} onClick={() => save({ notes }, 'Notes saved')}>
            Save notes
          </PillButton>
        ) : null}
        {typeof creator.strikes === 'number' ? <p className="text-caption text-on-surface-variant">Active strikes: {creator.strikes}</p> : null}
      </div>
    </GlassCard>
  );
}

export default function CreatorViewPage() {
  return (
    <RequirePermission permission={P.creatorRead}>
      <CreatorView />
    </RequirePermission>
  );
}
