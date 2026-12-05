'use client';

import { useCampaignMatch, useCreatorCampaign, useLookups } from '@velvet/api-client';
import {
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  PageHeader,
  PillButton,
  SectionTitle,
  SkeletonCard,
  TypeBadge,
  categoryCover,
  daysUntil,
  formatCount,
  formatDate,
  PageAvatar,
} from '@velvet/ui';
import { BadgeCheck, CalendarDays, Check, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { feedValue } from '@/features/feed/feed-card';
import { routes } from '@/lib/routes';
import { ReportButton } from '@/features/trust/report-sheet';
import { ApplySheet } from './apply-sheet';
import { MatchChip, WhyMatchSheet } from '@/features/discovery/match-chip';

export function CampaignView({ id }: { id: string | null }) {
  const query = useCreatorCampaign(id);
  const lookups = useLookups();
  const [open, setOpen] = useState(false);
  const match = useCampaignMatch(id);
  const [whyOpen, setWhyOpen] = useState(false);

  if (!id) return <EmptyState image="emptySearch" title="Campaign not found" />;
  if (query.isPending) return <SkeletonCard media lines={6} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const c = query.data;
  const author = c.page ?? {
    name: c.brand.name,
    logoUrl: c.brand.logoUrl,
    verified: c.brand.verified,
    slug: null as string | null,
    categoryKey: c.criteria.category ?? c.brand.category,
    avatarFallback: undefined as { initials: string; seed?: number; hue?: number } | undefined,
  };
  const category = lookups.data?.categories.find((x) => x.key === (c.criteria.category ?? c.brand.category));
  const left = daysUntil(c.deadline);
  const full = c.slotsFilled >= c.slots;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        align="start"
        backHref={routes.creator.home}
        title={c.title}
        actions={<ReportButton targetType="campaign" targetId={c.id} targetName="this campaign" />}
      />
      <WhyMatchSheet match={match.data} title={c.title} open={whyOpen} onOpenChange={setWhyOpen} />
      <article className="glass fade-up overflow-hidden rounded-card-xl">
        <div className="relative aspect-video">
          <ImageWithFallback
            src={c.coverUrl}
            fallback={categoryCover(c.criteria.category ?? c.brand.category)}
            alt={c.title}
            fill
            priority
          />
          <span className="absolute left-3 top-3">
            <TypeBadge type={c.type} />
          </span>
          {match.data ? <MatchChip match={match.data} onClick={() => setWhyOpen(true)} className="absolute bottom-3 left-3 shadow" /> : null}
        </div>
        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <PageAvatar page={author} size={48} />
            <div className="min-w-0 flex-1">
              {author.slug ? (
                <Link
                  href={routes.publicPage(author.slug)}
                  className="flex items-center gap-1 text-label font-semibold text-on-surface hover:underline"
                >
                  {author.name}
                  {author.verified ? <BadgeCheck aria-label="Verified" className="size-4 text-accent" /> : null}
                </Link>
              ) : (
                <p className="text-label font-semibold text-on-surface">{author.name}</p>
              )}
              <p className="text-caption text-on-surface-variant">{category ? `${category.emoji} ${category.label}` : c.brand.category}</p>
            </div>
            <p className="text-title tabular text-on-surface">{feedValue(c)}</p>
          </div>
          <div className="stagger-in grid grid-cols-3 gap-2 text-center">
            <div className="rounded-card bg-surface-muted/70 p-3">
              <CalendarDays className="mx-auto size-4 text-accent" />
              <p className="mt-1 text-label font-semibold text-on-surface">
                {left !== null && left >= 0 ? `${left}d left` : formatDate(c.deadline)}
              </p>
            </div>
            <div className="rounded-card bg-surface-muted/70 p-3">
              <Users className="mx-auto size-4 text-accent" />
              <p className="mt-1 text-label font-semibold tabular text-on-surface">
                {c.slotsFilled}/{c.slots} slots
              </p>
            </div>
            <div className="rounded-card bg-surface-muted/70 p-3">
              <Check className="mx-auto size-4 text-accent" />
              <p className="mt-1 text-label font-semibold tabular text-on-surface">{formatCount(c.applicantsCount)} applied</p>
            </div>
          </div>
        </div>
      </article>

      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
        <SectionTitle title="Deliverables" />
        <ul className="flex flex-wrap gap-2">
          {c.deliverables.map((d) => (
            <li key={d} className="pearl max-w-full break-words rounded-pill bg-chip px-3 py-1 text-label text-on-surface">
              {d}
            </li>
          ))}
        </ul>
        <SectionTitle title="Guidelines" />
        <p className="whitespace-pre-line text-body text-on-surface">{c.guidelines}</p>
        <SectionTitle title="Who can apply" />
        <p className="text-body text-on-surface-variant">
          {c.criteria.tiers.join(', ') || 'All tiers'}
          {c.criteria.languages.length ? ` · ${c.criteria.languages.join(', ')}` : ''}
          {c.criteria.locations.length ? ` · ${c.criteria.locations.join(', ')}` : ''}
          {c.criteria.minFollowers ? ` · ${formatCount(c.criteria.minFollowers)}+ followers` : ''}
        </p>
      </GlassCard>

      <div className="sticky bottom-28 z-10 flex justify-center lg:bottom-6">
        {c.hasApplied ? (
          <span className="glass pop-in inline-flex items-center gap-2 rounded-pill px-6 py-3 text-label font-semibold text-success">
            <Check className="size-4" /> Applied
          </span>
        ) : (
          <PillButton disabled={full || c.status !== 'live'} onClick={() => setOpen(true)} className="shadow-[var(--shadow-soft)]">
            {full ? 'Slots full' : c.status !== 'live' ? 'Closed' : `Apply · ${c.creditCost} credit${c.creditCost === 1 ? '' : 's'}`}
          </PillButton>
        )}
      </div>
      <ApplySheet campaign={c} open={open} onOpenChange={setOpen} />
    </div>
  );
}
