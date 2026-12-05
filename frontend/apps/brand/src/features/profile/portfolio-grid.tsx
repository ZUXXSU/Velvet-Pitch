'use client';

import type { PortfolioItem } from '@velvet/api-client';
import { Dialog, ImageWithFallback, PillButton, StatPill, formatCount, pillButtonClass, titleCase } from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { ChevronLeft, ChevronRight, ExternalLink, Eye, Heart } from 'lucide-react';
import { useState } from 'react';

export function PortfolioGrid({ items, limit }: { items: PortfolioItem[]; limit?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = limit ? items.slice(0, limit) : items;
  const cur = open === null ? null : items[open];
  const step = (d: number) => setOpen((i) => (i === null ? i : (i + d + items.length) % items.length));

  return (
    <>
      <ul aria-label="Portfolio" className="stagger-in grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((it, i) => (
          <li key={it.id} className="min-w-0">
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="press group relative block aspect-square w-full overflow-hidden rounded-card bg-surface-muted text-left"
              aria-label={`Open ${it.title}`}
            >
              <ImageWithFallback src={it.coverUrl} fallback={images.coverCreatorDefault} alt="" fill />
              <span className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-transparent" />
              <span className="absolute inset-x-0 bottom-0 min-w-0 p-2.5 text-white">
                <span className="block truncate text-label font-semibold">{it.title}</span>
                <span className="block truncate text-caption opacity-90">{it.brandName}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={!!cur} onOpenChange={(o) => !o && setOpen(null)} title={cur?.title ?? ''} description={cur ? `${cur.brandName} · ${titleCase(cur.type)}` : undefined} size="lg">
        {cur ? (
          <div className="space-y-4">
            <div className="relative aspect-[4/5] max-h-[60dvh] w-full overflow-hidden rounded-card bg-surface-muted sm:aspect-video">
              <ImageWithFallback src={cur.coverUrl} fallback={images.coverCreatorDefault} alt={cur.title} fill fit="contain" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {typeof cur.views === 'number' ? <StatPill icon={<Eye />} value={formatCount(cur.views)} label="views" /> : null}
              {typeof cur.likes === 'number' ? <StatPill icon={<Heart />} value={formatCount(cur.likes)} label="likes" /> : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {items.length > 1 ? (
                <div className="flex gap-2">
                  <PillButton size="sm" variant="ghost" trailingIcon={null} leadingIcon={<ChevronLeft />} onClick={() => step(-1)}>
                    Previous
                  </PillButton>
                  <PillButton size="sm" variant="ghost" trailingIcon={null} leadingIcon={<ChevronRight />} onClick={() => step(1)}>
                    Next
                  </PillButton>
                </div>
              ) : (
                <span />
              )}
              {cur.link ? (
                <a href={cur.link} target="_blank" rel="noopener noreferrer" className={pillButtonClass({ variant: 'secondary', size: 'sm' })}>
                  <ExternalLink className="size-4" /> Open post
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
