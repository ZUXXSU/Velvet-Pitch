'use client';

import { trackSponsored, useSponsoredSearch } from '@velvet/api-client';
import { ImageWithFallback, categoryCover } from '@velvet/ui';
import { Megaphone } from 'lucide-react';
import Link from 'next/link';

export function SponsoredSearchStrip({ q, category, campaignHref, pageHref }: { q: string; category?: string; campaignHref: (id: string) => string; pageHref: (slug: string) => string }) {
  const s = useSponsoredSearch({ q, category: category || undefined, limit: 2 }, q.trim().length > 0);
  const campaigns = s.data?.campaigns ?? [];
  const pages = s.data?.pages ?? [];
  if (!campaigns.length && !pages.length) return null;
  return (
    <section aria-label="Sponsored results" className="stagger-in mx-auto grid max-w-2xl gap-3">
      {campaigns.map((c) => (
        <Link
          key={c.boostId}
          href={campaignHref(c.campaign.id)}
          onClick={() => trackSponsored(c.boostId, 'search')}
          className="glass-rose fade-up flex items-center gap-3 rounded-card-xl p-3 transition-transform hover:-translate-y-0.5"
        >
          <ImageWithFallback src={c.campaign.coverUrl} fallback={categoryCover(c.campaign.category)} alt="" className="size-16 shrink-0 rounded-card object-cover" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-label font-semibold text-on-surface">{c.campaign.title}</span>
            <span className="block truncate text-caption text-on-surface-variant">{c.campaign.brand.name}</span>
          </span>
          <SponsoredLabel label={c.label} />
        </Link>
      ))}
      {pages.map((p) => (
        <Link
          key={p.boostId}
          href={pageHref(p.page.slug)}
          onClick={() => trackSponsored(p.boostId, 'search')}
          className="glass fade-up flex items-center gap-3 rounded-card-xl p-3 transition-transform hover:-translate-y-0.5"
        >
          <ImageWithFallback src={p.page.logoUrl} fallback={categoryCover(p.page.category)} alt="" className="size-12 shrink-0 rounded-full object-cover" />
          <span className="min-w-0 flex-1 truncate text-label font-semibold text-on-surface">{p.page.name}</span>
          <SponsoredLabel label={p.label} />
        </Link>
      ))}
    </section>
  );
}

export function SponsoredLabel({ label = 'Sponsored' }: { label?: string }) {
  return (
    <span className="pearl inline-flex shrink-0 items-center gap-1 rounded-pill bg-white/40 px-2.5 py-1 text-caption font-semibold text-on-surface">
      <Megaphone className="size-3" /> {label}
    </span>
  );
}
