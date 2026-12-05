'use client';

import type { MediaKitData } from '@velvet/api-client';
import { Avatar, GlassCard, SectionTitle, StatTile, formatCount, formatDate, formatPaise, formatPercent } from '@velvet/ui';
import { BadgeCheck, Eye, Handshake, Heart, Star, Users } from 'lucide-react';
import { FlairBadges } from './flair';

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

export function MediaKitView({ data }: { data: MediaKitData }) {
  const c = data.creator;
  const maxF = Math.max(1, ...data.audience.platforms.map((p) => p.followers));
  return (
    <div className="space-y-4">
      <GlassCard radius="xl" padding="none" className="fade-up overflow-hidden">
        <div className="bg-linear-to-br from-[#2b0f1e] via-[#7a1f4a] to-[#e8a1b8] p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-center gap-4">
            <span className="pop-in rounded-full ring-4 ring-white/40">
              <Avatar src={c.avatarUrl} name={c.name} size={76} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1.5 text-h2">
                <span className="break-words">{c.name}</span>
                {c.verified ? <BadgeCheck className="size-5 shrink-0" aria-label="Verified" /> : null}
              </h2>
              <p className="break-words text-label text-white/80">
                @{c.handle} · {title(c.category)} · {title(c.tier)}
                {c.city ? ` · ${c.city}` : ''}
              </p>
              <FlairBadges flair={data.flair} className="mt-2" />
            </div>
          </div>
          {c.bio ? <p className="mt-4 whitespace-pre-line break-words text-body text-white/90">{c.bio}</p> : null}
        </div>
      </GlassCard>
      <div className="stagger-in grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile icon={<Users />} label="Followers" value={formatCount(data.stats.followers)} />
        <StatTile icon={<Heart />} label="Engagement" value={formatPercent(data.stats.engagementRate)} />
        <StatTile icon={<Eye />} label="Avg views" value={formatCount(data.stats.avgViews)} />
        <StatTile icon={<Handshake />} label="Collabs" value={String(data.stats.collabs)} />
        <StatTile icon={<Star />} label="Brand rating" value={data.stats.rating != null ? `${data.stats.rating.toFixed(1)} (${data.stats.ratingCount})` : '—'} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Audience" />
          {data.audience.platforms.length ? (
            data.audience.platforms.map((p) => (
              <div key={p.platform} className="space-y-1">
                <div className="flex justify-between text-label text-on-surface">
                  <span>{title(p.platform)}</span>
                  <span className="tabular">{formatCount(p.followers)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-accent/10">
                  <div className="h-full rounded-full bg-linear-to-r from-accent to-fuchsia-300 transition-[width] duration-700" style={{ width: `${Math.max(4, (p.followers / maxF) * 100)}%` }} />
                </div>
              </div>
            ))
          ) : (
            <p className="text-caption text-on-surface-variant">Connect socials to show audience data.</p>
          )}
          {data.audience.languages.length ? <p className="text-caption text-on-surface-variant">Languages: {data.audience.languages.join(', ')}</p> : null}
        </GlassCard>
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
          <SectionTitle title="Rate card" />
          <ul className="divide-y divide-outline/40">
            {data.rateCard.map((r) => (
              <li key={r.label} className="flex justify-between gap-3 py-2 text-label">
                <span className="min-w-0 text-on-surface">{r.label}</span>
                <span className="tabular font-semibold text-on-surface">{formatPaise(r.pricePaise)}</span>
              </li>
            ))}
          </ul>
          <p className="text-caption text-on-surface-variant">Indicative rates, exclusive of taxes.</p>
        </GlassCard>
      </div>
      {data.portfolio.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Top work" />
          <div className="stagger-in grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.portfolio.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-2xl bg-surface-muted">
                {p.coverUrl ? <img src={p.coverUrl} alt="" className="aspect-square w-full object-cover" loading="lazy" /> : <div className="aspect-square w-full bg-linear-to-br from-accent/20 to-fuchsia-200/40" />}
                <div className="p-2">
                  <p className="truncate text-label font-semibold text-on-surface">{p.title}</p>
                  <p className="truncate text-caption text-on-surface-variant">{p.brandName}</p>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      ) : null}
      {data.pastCollabs.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-2">
          <SectionTitle title="Past collaborations" />
          <ul className="divide-y divide-outline/40">
            {data.pastCollabs.map((c2, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-label">
                <span className="min-w-0 text-on-surface">
                  <b>{c2.brandName}</b> · {c2.campaignTitle}
                </span>
                <span className="text-caption text-on-surface-variant">{formatDate(c2.completedAt)}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
    </div>
  );
}
