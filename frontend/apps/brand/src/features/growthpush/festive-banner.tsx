'use client';

import { useActiveFestive } from '@velvet/api-client';
import { pillButtonClass } from '@velvet/ui';
import { ArrowRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Countdown } from '@/features/growth/countdown';

const KEY = 'velvet.festive.dismissed';

function readDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function FestiveBanner({ storeHref, className }: { storeHref: string; className?: string }) {
  const q = useActiveFestive();
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => setDismissed(readDismissed()), []);
  const c = q.data?.campaign;
  if (!c || dismissed === null || dismissed.includes(c.key)) return null;
  const dismiss = () => {
    const next = [...dismissed, c.key];
    setDismissed(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next.slice(-20)));
    } catch {}
  };
  const href = c.banner.ctaLink || storeHref;
  const endsAt = new Date((q.dataUpdatedAt || Date.now()) + c.endsInSeconds * 1000).toISOString();
  return (
    <section
      aria-label={c.name}
      className={`fade-up relative overflow-hidden rounded-card-xl p-5 text-white shadow-lg sm:p-6 ${className ?? ''}`}
      style={{ backgroundImage: `linear-gradient(135deg, ${c.accent}, ${c.accentSecondary})` }}
    >
      <div className="glitter pointer-events-none absolute inset-0 opacity-40" />
      {c.banner.imageUrl ? <img src={c.banner.imageUrl} alt="" className="pointer-events-none absolute -right-6 bottom-0 hidden h-full max-h-40 object-contain opacity-90 sm:block" /> : null}
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="absolute right-3 top-3 z-10 flex size-8 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
        <X className="size-4" />
      </button>
      <div className="relative flex flex-wrap items-center gap-4 pr-8 sm:pr-40">
        {c.emoji ? <span className="pop-in text-4xl" aria-hidden>{c.emoji}</span> : null}
        <div className="min-w-0 flex-1 basis-60">
          <p className="break-words font-display text-h3">{c.banner.title}</p>
          <p className="break-words text-body opacity-90">{c.banner.body}</p>
          {c.offer?.couponCode ? <p className="mt-1 text-caption font-semibold">Use code {c.offer.couponCode}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-pill bg-white/25 px-3 py-1 text-caption font-semibold">
            Ends in <Countdown endsAt={endsAt} className="tabular" />
          </span>
          <Link href={href} className={pillButtonClass({ size: 'sm', variant: 'secondary' })}>
            {c.banner.ctaLabel || 'Shop the offer'} <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
