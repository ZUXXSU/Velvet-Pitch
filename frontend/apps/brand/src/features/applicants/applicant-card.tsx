'use client';

import type { Flair } from '@velvet/api-client';
import { FlairBadges } from '@/features/creator-tools/flair';
import type { Application, CreatorPublic, Match } from '@velvet/api-client';
import {
  Avatar,
  Checkbox,
  StatusChip,
  TrustBadge,
  cn,
  formatCount,
  formatPercent,
  formatRelative,
} from '@velvet/ui';
import { Crown, Eye, Heart, MapPin, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { tierLabel } from '@/lib/labels';
import { MatchChip } from '@/features/discovery/match-chip';

export function CreatorSummary({ creator, size = 56 }: { creator: CreatorPublic; size?: number }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar src={creator.avatarUrl} name={creator.name} size={size} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 truncate text-title text-on-surface">
          <span className="truncate">{creator.name}</span>
          {creator.premium ? <Crown aria-label="Premium creator" className="size-4 shrink-0 text-warning" /> : null}
        </p>
        <p className="flex items-center gap-1 truncate text-caption text-on-surface-variant">
          <span className="truncate">@{creator.handle.replace(/^@/, '')}</span>
          <span aria-hidden>·</span>
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">{creator.city}</span>
        </p>
      </div>
    </div>
  );
}

export function CreatorMetrics({ creator, className }: { creator: CreatorPublic; className?: string }) {
  return (
    <div className={cn('grid grid-cols-3 gap-2', className)}>
      {[
        { icon: <Users />, label: 'Followers', value: formatCount(creator.followers) },
        { icon: <Heart />, label: 'Engagement', value: formatPercent(creator.engagementRate) },
        { icon: <Eye />, label: 'Avg views', value: formatCount(creator.avgViews) },
      ].map((m) => (
        <div key={m.label} className="rounded-[18px] bg-surface-muted px-3 py-2.5">
          <p className="flex min-w-0 items-center gap-1 truncate text-caption text-on-surface-variant [&_svg]:size-3.5 [&_svg]:shrink-0">
            {m.icon}
            {m.label}
          </p>
          <p className="mt-0.5 text-title tabular text-on-surface">{m.value}</p>
        </div>
      ))}
    </div>
  );
}

export interface ApplicantCardProps {
  application: Application;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  onOpen?: () => void;
  actions?: ReactNode;
  showCampaign?: boolean;
  match?: Match;
  onMatch?: () => void;
  flair?: Flair | null;
}

export function ApplicantCard({ application, selected, onSelectedChange, onOpen, actions, showCampaign, match, onMatch, flair }: ApplicantCardProps) {
  const c = application.creator;
  return (
    <article
      className={cn(
        'card-solid flex flex-col gap-4 rounded-card p-5 transition-shadow',
        selected && 'ring-2 ring-primary',
      )}
    >
      <div className="flex items-start gap-3">
        {onSelectedChange ? (
          <Checkbox
            checked={!!selected}
            onCheckedChange={onSelectedChange}
            label={`Select ${c?.name ?? 'applicant'}`}
            className="mt-4"
          />
        ) : null}
        <button type="button" onClick={onOpen} disabled={!onOpen} className="min-w-0 flex-1 text-left disabled:cursor-default">
          {c ? (
            <CreatorSummary creator={c} />
          ) : (
            <p className="text-title text-on-surface-variant">Creator unavailable</p>
          )}
        </button>
        <StatusChip status={application.status} />
      </div>

      {c ? (
        <div className="flex flex-wrap items-center gap-2">
          {match ? <MatchChip match={match} onClick={onMatch} /> : null}
          <FlairBadges flair={flair} compact />
          <TrustBadge score={c.trustScore} band={c.trustBand} />
          <span className="inline-flex h-6 items-center rounded-pill bg-chip px-2.5 text-[11px] font-semibold text-on-surface">
            {tierLabel(c.tier)}
          </span>
          <span className="inline-flex h-6 items-center rounded-pill bg-surface-muted px-2.5 text-[11px] font-medium capitalize text-on-surface-variant">
            {c.category}
          </span>
          {c.languages.slice(0, 2).map((l) => (
            <span key={l} className="inline-flex h-6 items-center rounded-pill bg-surface-muted px-2.5 text-[11px] text-on-surface-variant">
              {l}
            </span>
          ))}
        </div>
      ) : null}

      {c ? <CreatorMetrics creator={c} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 truncate text-caption text-on-surface-variant">
          {showCampaign ? <span className="font-medium text-on-surface">{application.campaign.title} · </span> : null}
          Applied {formatRelative(application.appliedAt)}
        </p>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
    </article>
  );
}
