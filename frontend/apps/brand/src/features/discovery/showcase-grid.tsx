'use client';

import { useShowcase, type ShowcaseItem } from '@velvet/api-client';
import { BrandedCover, ImageWithFallback, categoryCover, formatCount, formatDate } from '@velvet/ui';
import { Eye, Heart, Trophy } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';

export function ShowcaseCard({ item, perspective }: { item: ShowcaseItem; perspective: 'creator' | 'page' }) {
  return (
    <article className="glass press overflow-hidden rounded-card-xl">
      <div className="relative aspect-video overflow-hidden">
        {item.coverUrl ? <ImageWithFallback src={item.coverUrl} fallback={categoryCover(null)} alt={item.campaignTitle} fill /> : <BrandedCover seed={item.campaignId} label={item.brandName} />}
      </div>
      <div className="space-y-2 p-4">
        <h3 className="line-clamp-2 text-label font-semibold text-on-surface">{item.campaignTitle}</h3>
        <p className="truncate text-caption text-on-surface-variant">
          {perspective === 'creator' ? (
            item.pageSlug ? (
              <Link href={routes.publicPage(item.pageSlug)} className="hover:text-accent-text">
                with {item.brandName}
              </Link>
            ) : (
              `with ${item.brandName}`
            )
          ) : (
            <Link href={routes.creatorPublic(item.creatorHandle)} className="hover:text-accent-text">
              with {item.creatorName}
            </Link>
          )}
          {item.completedAt ? ` · ${formatDate(item.completedAt)}` : ''}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-on-surface-variant">
          <span className="inline-flex items-center gap-1 tabular">
            <Eye className="size-3.5" /> {formatCount(item.reach)} reach
          </span>
          <span className="inline-flex items-center gap-1 tabular">
            <Heart className="size-3.5" /> {formatCount(item.engagement)} engagements
          </span>
        </div>
      </div>
    </article>
  );
}

export function ShowcaseSection({ kind, keyValue }: { kind: 'creator' | 'page'; keyValue: string | null | undefined }) {
  const q = useShowcase(kind, keyValue);
  const items = q.data?.data ?? [];
  if (!items.length) return null;
  return (
    <section className="fade-up space-y-3" aria-label="Collab showcase">
      <h2 className="flex items-center gap-2 text-title text-on-surface">
        <Trophy className="size-5 text-gold" /> Collab showcase
      </h2>
      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <ShowcaseCard key={i.applicationId} item={i} perspective={kind} />
        ))}
      </div>
    </section>
  );
}
