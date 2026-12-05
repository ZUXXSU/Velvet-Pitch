'use client';

import {
  isApiError,
  useBranchCampaigns,
  useFollowPage,
  usePageBranches,
  usePageCampaigns,
  usePageReviews,
  usePublicPage,
} from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, SegmentedPills, formatDate, toast, PageAvatar } from '@velvet/ui';
import { BadgeCheck, GitBranch, Globe } from 'lucide-react';
import Link from 'next/link';
import { ReportButton } from '@/features/trust/report-sheet';
import { ShareButton } from '@/features/profile/share-button';
import { ReviewsList } from '@/features/trust/reviews-list';
import { TrustCard } from '@/features/discovery/trust-card';
import { ShowcaseSection } from '@/features/discovery/showcase-grid';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { FeedList } from '@/features/feed/feed-list';
import { PageNetworkExtras } from '@/features/network/page-network';
import { SimilarBrands } from '@/features/network/trending-section';
import { routes } from '@/lib/routes';
import { PageHero, PageHeroSkeleton } from './page-hero';
import { PostsSection } from '@/features/social/posts-section';
import { useEditablePages } from '@/features/social/post-composer';

const tabValues = ['opportunities', 'posts', 'branches', 'reviews', 'about', 'managed'] as const;
const socialLabels = { instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn', facebook: 'Facebook' } as const;

export function PublicPageView({ slug }: { slug: string | null }) {
  const router = useRouter();
  const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(tabValues).withDefault('opportunities'));
  const page = usePublicPage(slug);
  const campaigns = usePageCampaigns(slug);
  const follow = useFollowPage();
  const isMaster = page.data?.kind === 'master';
  const branches = usePageBranches(isMaster && tab === 'branches' ? slug : null);
  const branchCampaigns = useBranchCampaigns(slug, isMaster && tab === 'branches');
  const reviews = usePageReviews(slug, tab === 'reviews');
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const editable = useEditablePages();

  if (!slug) return <EmptyState image="emptySearch" title="Page not found" description="This link is missing a page name." />;
  if (page.isPending)
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <PageHeroSkeleton />
        <div aria-hidden className="shimmer h-12 rounded-pill bg-surface-muted" />
        <div aria-hidden className="shimmer h-72 rounded-card-xl bg-surface-muted" />
      </div>
    );
  if (page.isError) {
    return isApiError(page.error) && page.error.status === 404 ? (
      <div className="card-solid fade-up mx-auto w-full max-w-3xl rounded-card-xl">
        <EmptyState image="emptySearch" title="Page not found" description="It may have been renamed or removed." />
      </div>
    ) : (
      <ErrorState error={page.error} onRetry={() => void page.refetch()} />
    );
  }
  const p = page.data;
  const socials = Object.entries(p.socials ?? {}).filter(([, v]) => !!v) as [keyof typeof socialLabels, string][];

  const following = optimistic ?? p.following;
  const onFollow = () => {
    const next = !following;
    setOptimistic(next);
    follow.mutate(
      { slug: p.slug, follow: next },
      {
        onSettled: () => setOptimistic(null),
        onError: (e) => {
          if (isApiError(e) && e.status === 401) return router.push(routes.login);
          toast.error(isApiError(e) && e.status === 403 ? 'Following is available to creator accounts' : e);
        },
      },
    );
  };

  const cards =
    '[&_.max-w-2xl]:max-w-none [&_.stagger-in>*]:transition-[transform,box-shadow] [&_.stagger-in>*]:duration-200 motion-safe:[&_.stagger-in>*:hover]:-translate-y-1 [&_.stagger-in>*:hover]:shadow-[var(--shadow-soft)]';

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHero
        page={p}
        following={following}
        busy={false}
        onToggleFollow={onFollow}
        actions={
          <>
            <ShareButton path={routes.publicPage(p.slug)} title={`${p.name} on Velvet Pitch`} />
            <ReportButton targetType="page" targetId={p.id} targetName={p.name} size="sm" />
          </>
        }
      />
      {p.parent ? (
        <Link
          href={routes.publicPage(p.parent.slug)}
          className="glass press fade-up inline-flex items-center gap-2 rounded-pill px-4 py-2 text-label text-on-surface"
        >
          <GitBranch className="size-4 text-accent" /> Branch of <span className="font-semibold">{p.parent.name}</span>
        </Link>
      ) : null}
      <PageNetworkExtras page={p} />
      <div className="sticky top-2 z-20 min-w-0">
      <SegmentedPills
        fullWidth
        className="shadow-[var(--shadow-soft)] backdrop-blur-xl"
        ariaLabel="Page sections"
        value={tab}
        onChange={(v) => void setTab(v === 'opportunities' ? null : v)}
        options={[
          { value: 'opportunities', label: 'Opportunities', count: p.campaignsCount },
          { value: 'posts', label: 'Posts' },
          ...(isMaster ? [{ value: 'branches' as const, label: 'Branches', count: p.branchesCount }] : []),
          { value: 'reviews', label: 'Reviews', count: p.rating?.count },
          { value: 'about', label: 'About' },
          { value: 'managed', label: 'Managed by', count: p.brands.length },
        ]}
      />
      </div>
      <div key={tab} className={`fade-up ${cards}`}>
        {tab === 'opportunities' ? (
          <FeedList query={campaigns} emptyTitle="No live opportunities" emptyDescription={`${p.name} has nothing open right now.`} />
        ) : tab === 'posts' ? (
          <PostsSection scope="page" keyValue={p.slug} canPost={editable.some((e) => e.id === p.id)} pageId={p.id} ownerName={p.name} />
        ) : tab === 'branches' && isMaster ? (
          <div className="space-y-6">
            {branches.data?.data.length ? (
              <ul aria-label="Branches" className="stagger-in -mx-1 -my-2 flex gap-4 overflow-x-auto px-1 py-2 scrollbar-none">
                {branches.data.data.map((b) => (
                  <li key={b.id} className="shrink-0">
                    <Link
                      href={routes.publicPage(b.slug)}
                      className="glass press flex w-40 flex-col items-center gap-2 rounded-card p-4 text-center"
                    >
                      <PageAvatar page={b} size={56} />
                      <span className="line-clamp-2 text-label font-semibold text-on-surface">{b.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <FeedList
              query={branchCampaigns}
              emptyTitle="No branch opportunities"
              emptyDescription="Live campaigns from every branch appear here."
            />
          </div>
        ) : tab === 'reviews' ? (
          <div className="space-y-4">
            <TrustCard kind="page" keyValue={p.slug} />
            <ReviewsList query={reviews} rating={p.rating} canReply={false} />
          </div>
        ) : tab === 'about' ? (
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
            <p className="whitespace-pre-line text-body text-on-surface">{p.bio || 'No bio yet.'}</p>
            {p.website ? (
              <a
                href={p.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-label font-semibold text-accent-text"
              >
                <Globe className="size-4" /> {p.website.replace(/^https?:\/\//, '')}
              </a>
            ) : null}
            {socials.length ? (
              <ul aria-label="Social profiles" className="flex flex-wrap gap-2">
                {socials.map(([k, v]) => (
                  <li key={k} className="pearl rounded-pill bg-chip px-3 py-1 text-caption text-on-surface">
                    {socialLabels[k]} · {v}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-caption text-on-surface-variant">On Velvet Pitch since {formatDate(p.createdAt)}</p>
          </GlassCard>
        ) : (
          p.brands.length === 0 ? (
            <div className="card-solid rounded-card-xl">
              <EmptyState image="emptySearch" title="No managers listed" description="This page has no public managing brands." />
            </div>
          ) : (
          <ul aria-label="Managed by" className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
            {p.brands.map((b) => (
              <li key={b.id} className="glass flex items-center gap-4 rounded-card p-4">
                <PageAvatar page={b} size={48} />
                <span className="flex items-center gap-1 text-label font-semibold text-on-surface">
                  {b.name}
                  {b.verified ? <BadgeCheck aria-label="Verified" className="size-4 text-accent" /> : null}
                </span>
              </li>
            ))}
          </ul>
          )
        )}
      </div>
      <ShowcaseSection kind="page" keyValue={p.slug} />
      <SimilarBrands slug={p.slug} />
    </div>
  );
}
