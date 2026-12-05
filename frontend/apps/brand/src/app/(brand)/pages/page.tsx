'use client';

import { useMyPages } from '@velvet/api-client';
import {
  CountUp,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  SectionTitle,
  SkeletonList,
  StatTile,
  VelvetBarChart,
  circleIconButtonClass,
  formatCount,
  pillButtonClass,
  PageAvatar,
} from '@velvet/ui';
import { BadgeCheck, ExternalLink, Heart, LayoutTemplate, Megaphone, Pencil, Plus, Star } from 'lucide-react';
import Link from 'next/link';
import { PathToVerified } from '@/features/trust/path-to-verified';
import { TierBadge } from '@/features/trust/tier-badge';
import { useActivePage } from '@/lib/active-page';
import { routes } from '@/lib/routes';

export default function MyPagesPage() {
  const query = useMyPages();
  const { page: active, setActive } = useActivePage();
  const pages = query.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        title="My pages"
        subtitle="The public brand pages creators see and follow."
        actions={
          <Link href={routes.newPage} aria-label="New page" title="New page" className={circleIconButtonClass('ink', 'lg')}>
            <Plus />
          </Link>
        }
      />
      {query.isPending ? (
        <SkeletonList rows={3} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : pages.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState
            image="emptyCampaigns"
            title="No pages yet"
            description="Create a page so creators can discover and follow your brand."
            action={
              <Link href={routes.newPage} className={pillButtonClass({ variant: 'ink', size: 'md' })}>
                <Plus className="size-4" /> New page
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <section aria-label="Page insights" className="space-y-3">
            <div className="stagger-in grid grid-cols-3 gap-3">
              <StatTile icon={<Heart />} label="Followers" value={<CountUp value={pages.reduce((n, p) => n + p.followersCount, 0)} />} />
              <StatTile
                icon={<Megaphone />}
                label="Live campaigns"
                tone="success"
                value={<CountUp value={pages.reduce((n, p) => n + p.campaignsCount, 0)} />}
              />
              <StatTile icon={<LayoutTemplate />} label="Pages" tone="info" value={<CountUp value={pages.length} />} />
            </div>
            {pages.length > 1 ? (
              <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
                <SectionTitle title="Followers by page" />
                <VelvetBarChart
                  data={[...pages]
                    .sort((a, b) => b.followersCount - a.followersCount)
                    .map((p) => ({
                      name: p.name,
                      followers: p.followersCount,
                    }))}
                  showYAxis
                  xKey="name"
                  series={[{ key: 'followers', label: 'Followers' }]}
                  formatValue={formatCount}
                  height={220}
                />
              </GlassCard>
            ) : null}
          </section>
          <ul className="stagger-in grid grid-cols-1 gap-4 md:grid-cols-2">
            {pages.map((p) => {
              const isActive = active?.id === p.id;
              return (
                <li
                  key={p.id}
                  className="glass flex min-w-0 flex-col gap-4 rounded-card-xl p-5 transition-[transform,box-shadow] duration-200 hover:shadow-[var(--shadow-soft)] motion-safe:hover:-translate-y-1"
                >
                  <div className="flex items-center gap-3">
                    <PageAvatar page={p} size={56} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 text-title text-on-surface">
                        <span className="truncate">{p.name}</span>
                        {p.verified ? <BadgeCheck aria-label="Verified" className="size-4 text-accent" /> : null}
                        {p.verified && p.tier === 'verified' ? null : <TierBadge tier={p.tier} />}
                      </p>
                      <p className="truncate text-caption text-on-surface-variant">
                        @{p.slug} · {formatCount(p.followersCount)} followers · {p.campaignsCount} live · {p.myRole}
                      </p>
                    </div>
                    {isActive ? (
                      <span className="pop-in rounded-pill bg-accent-soft px-3 py-1 text-caption font-semibold text-accent-text">
                        Active
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={routes.editPage(p.id)}
                      className={pillButtonClass({
                        variant: 'secondary',
                        size: 'sm',
                      })}
                    >
                      <Pencil className="size-4" /> Manage
                    </Link>
                    <Link
                      href={routes.publicPage(p.slug)}
                      className={pillButtonClass({
                        variant: 'ghost',
                        size: 'sm',
                      })}
                    >
                      <ExternalLink className="size-4" /> View
                    </Link>
                    {!isActive ? (
                      <button
                        type="button"
                        onClick={() => setActive(p.id)}
                        className={pillButtonClass({
                          variant: 'ghost',
                          size: 'sm',
                        })}
                      >
                        <Star className="size-4" /> Make active
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <PathToVerified side="brand" />
        </>
      )}
    </div>
  );
}
