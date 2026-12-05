'use client';

import { useCreatorFollowing } from '@velvet/api-client';
import { EmptyState, ErrorState, PageHeader, SkeletonList, formatCount, pillButtonClass, PageAvatar } from '@velvet/ui';
import { BadgeCheck, Compass } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';

export default function FollowingPage() {
  const q = useCreatorFollowing({ pageSize: 50 });
  const list = q.data?.data ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Following" subtitle="Brand pages you follow." />
      {q.isPending ? (
        <SkeletonList rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <div className="card-solid fade-up rounded-card-xl">
          <EmptyState
            image="emptySearch"
            title="Not following anyone yet"
            description="Follow brand pages to hear about their campaigns first."
            action={
              <Link href={routes.creator.home} className={pillButtonClass({ size: 'md' })}>
                <Compass className="size-4" /> Discover
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="stagger-in grid grid-cols-1 gap-3">
          {list.map((p) => (
            <li key={p.id}>
              <Link
                href={routes.publicPage(p.slug)}
                className="glass press flex items-center gap-3 rounded-card p-3 transition-transform hover:-translate-y-0.5"
              >
                <PageAvatar page={p} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1 text-label font-semibold text-on-surface">
                    <span className="truncate">{p.name}</span>
                    {p.verified ? <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-accent" /> : null}
                  </span>
                  <span className="text-caption text-on-surface-variant">{formatCount(p.followersCount)} followers</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
