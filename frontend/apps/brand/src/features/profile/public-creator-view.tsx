'use client';

import { isApiError, usePublicCreator, usePublicCreatorReviews } from '@velvet/api-client';
import {
  Avatar,
  EmptyState,
  ErrorState,
  GlassCard,
  ImageWithFallback,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  StatTile,
  formatCount,
  formatDate,
  formatPercent,
  pillButtonClass,
  titleCase,
} from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { BadgeCheck, Briefcase, Camera, ExternalLink, Eye, Heart, MapPin, PlayCircle, Users } from 'lucide-react';
import Link from 'next/link';
import { ReportButton } from '@/features/trust/report-sheet';
import { ReviewsList } from '@/features/trust/reviews-list';
import { TierBadge } from '@/features/trust/tier-badge';
import { tierLabel } from '@/lib/labels';
import { routes } from '@/lib/routes';
import { PortfolioGrid } from './portfolio-grid';
import { ShareButton } from './share-button';
import { CityRank, CreatorHighlights, CreatorNetworkBar, SimilarCreators } from '@/features/network/creator-network';
import { TrustCard } from '@/features/discovery/trust-card';
import { AudienceQualityCard } from '@/features/trustsafety/audience-quality-card';
import { useAuth } from '@velvet/web-auth';
import { ShowcaseSection } from '@/features/discovery/showcase-grid';
import { PostsSection } from '@/features/social/posts-section';
import { PublicBioLinks, PublicFlairBadges } from '@/features/creator-tools/bio-links';

export function PublicCreatorView({ handle }: { handle: string | null }) {
  const { user } = useAuth();
  const q = usePublicCreator(handle);
  const reviews = usePublicCreatorReviews(handle, !!q.data);

  if (!handle) {
    return (
      <GlassCard>
        <EmptyState image="emptySearch" title="Creator not found" description="This link is missing a creator handle." />
      </GlassCard>
    );
  }
  if (q.isPending) {
    return (
      <div className="space-y-5">
        <Skeleton className="aspect-[3/1] w-full rounded-card-xl" />
        <SkeletonCard lines={4} />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return isApiError(q.error) && q.error.status === 404 ? (
      <GlassCard>
        <EmptyState image="emptySearch" title="Creator not found" description="This profile is private or no longer available." />
      </GlassCard>
    ) : (
      <GlassCard>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </GlassCard>
    );
  }

  const p = q.data;
  const path = routes.creatorPublic(p.handle);

  return (
    <div className="space-y-5">
      <GlassCard padding="none" radius="xl" className="fade-up overflow-hidden">
        <div className="relative aspect-[3/1] w-full bg-surface-muted">
          <ImageWithFallback src={p.coverUrl} fallback={images.coverCreatorDefault} alt="" fill priority />
          <div className="absolute inset-0 bg-linear-to-t from-black/40 to-transparent" />
        </div>
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-3">
            <span className="pop-in rounded-full ring-4 ring-surface">
              <Avatar src={p.avatarUrl} name={p.name} size={88} ring />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {p.viewer?.isSelf ? (
                <Link href={routes.creator.profile} className={pillButtonClass({ variant: 'ghost', size: 'sm' })}>
                  Edit profile
                </Link>
              ) : null}
              <ShareButton path={path} title={`${p.name} on Velvet Pitch`} text={p.bio ?? undefined} />
              {p.viewer?.isSelf ? null : <ReportButton targetType="creator" targetId={p.id} targetName={p.name} size="sm" />}
            </div>
          </div>
          <div className="mt-3 min-w-0 space-y-1.5">
            <h1 className="flex min-w-0 items-center gap-1.5 text-h2 text-on-surface">
              <span className="break-words">{p.name}</span>
              {p.verified ? <BadgeCheck aria-label="Verified" className="size-5 shrink-0 text-accent" /> : null}
            </h1>
            <p className="break-words text-label text-on-surface-variant">
              @{p.handle} · {tierLabel(p.tier)} · {titleCase(p.category)}
              {p.city ? (
                <span className="inline-flex items-center gap-1">
                  {' · '}
                  <MapPin className="size-3.5" /> {p.city}
                </span>
              ) : null}
            </p>
            {p.badges.length ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {p.badges.map((b) => (
                  <TierBadge key={b} tier={b} />
                ))}
              </div>
            ) : null}
            <PublicFlairBadges handle={p.handle} />
            {p.bio ? <p className="whitespace-pre-line break-words pt-2 text-body text-on-surface">{p.bio}</p> : null}
          </div>
        </div>
      </GlassCard>

      <PublicBioLinks handle={p.handle} />

      <GlassCard radius="xl" padding="md" className="fade-up space-y-4">
        <CreatorNetworkBar handle={p.handle} author={{ kind: 'creator', id: p.id, handle: p.handle, name: p.name, avatarUrl: p.avatarUrl ?? null, verified: p.verified }} />
        <CreatorHighlights handle={p.handle} isSelf={!!p.viewer?.isSelf} />
      </GlassCard>

      <div className="stagger-in grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        <StatTile icon={<Users />} label="Followers" value={formatCount(p.stats.followers)} />
        <StatTile icon={<Heart />} label="Engagement" value={formatPercent(p.stats.engagementRate)} />
        <StatTile icon={<Eye />} label="Avg views" value={formatCount(p.stats.avgViews)} />
      </div>

      {p.socials.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Socials" />
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {p.socials.map((s) => {
              const Icon = s.platform === 'youtube' ? PlayCircle : Camera;
              const body = (
                <>
                  <Icon className="size-5 shrink-0 text-accent-text" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-on-surface">@{s.handle.replace(/^@/, '')}</span>
                    <span className="block text-caption text-on-surface-variant">
                      {titleCase(s.platform)}
                      {typeof s.followers === 'number' ? ` · ${formatCount(s.followers)} followers` : ''}
                    </span>
                  </span>
                  {s.url ? <ExternalLink className="size-4 shrink-0 text-on-surface-variant" /> : null}
                </>
              );
              return (
                <li key={`${s.platform}-${s.handle}`} className="min-w-0">
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="press flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">
                      {body}
                    </a>
                  ) : (
                    <div className="flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </GlassCard>
      ) : null}

      <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
        <SectionTitle title="Portfolio" />
        {p.portfolio.length ? (
          <PortfolioGrid items={p.portfolio} />
        ) : (
          <EmptyState compact image="emptySearch" title="No portfolio yet" description="Work samples appear here once added." />
        )}
      </GlassCard>

      {p.recentCollabs.length ? (
        <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
          <SectionTitle title="Recent collabs" />
          <ul className="space-y-2">
            {p.recentCollabs.map((c, i) => {
              const body = (
                <>
                  <Briefcase className="size-5 shrink-0 text-accent-text" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-on-surface">{c.campaignTitle}</span>
                    <span className="block truncate text-caption text-on-surface-variant">
                      {c.brandName} · {formatDate(c.completedAt)}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={`${c.campaignTitle}-${i}`} className="min-w-0">
                  {c.brandPageSlug ? (
                    <Link href={routes.publicPage(c.brandPageSlug)} className="press flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </GlassCard>
      ) : null}

      <AudienceQualityCard creatorId={p.id} enabled={user?.kind === 'brand_member'} />
      <TrustCard kind="creator" keyValue={p.id} />
      <section aria-label="Posts" className="space-y-3">
        <h2 className="text-h3 text-on-surface">Posts</h2>
        <PostsSection scope="creator" keyValue={p.handle} canPost={!!p.viewer?.isSelf} ownerName={p.name} />
      </section>
      <ShowcaseSection kind="creator" keyValue={p.id} />
      <CityRank handle={p.handle} city={p.city} />
      <SimilarCreators handle={p.handle} />

      <section aria-label="Reviews" className="space-y-3">
        <SectionTitle title="Ratings & reviews" />
        <ReviewsList query={reviews} rating={{ average: p.rating.avg, count: p.rating.count }} />
      </section>
    </div>
  );
}
