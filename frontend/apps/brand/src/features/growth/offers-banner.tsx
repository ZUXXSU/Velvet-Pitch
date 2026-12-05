'use client';

import { useOffers } from '@velvet/api-client';
import { GlassCard, PillButton, toast } from '@velvet/ui';
import { Copy, Timer, Zap } from 'lucide-react';
import { Countdown } from './countdown';

export function OffersBanner({ className }: { className?: string }) {
  const q = useOffers();
  const now = Date.now();
  const offers = (q.data ?? []).filter((o) => new Date(o.endsAt).getTime() > now);
  if (!offers.length) return null;
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Coupon copied', { description: 'Apply it at checkout.' });
    } catch {
      toast.error('Could not copy');
    }
  };
  return (
    <div className={className}>
      <div className="stagger-in grid gap-3">
        {offers.map((o) => (
          <GlassCard key={o.id} radius="xl" padding="md" className="glass-rose fade-up relative overflow-hidden" aria-label={o.title}>
            <div className="glitter pointer-events-none absolute inset-0 opacity-50" />
            <div className="relative flex flex-wrap items-center gap-3">
              <span className="icon-3d flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-on-primary">
                <Zap className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words font-display text-h3">{o.title}</p>
                <p className="break-words text-body opacity-85">{o.body}</p>
              </div>
              <span className="pearl inline-flex items-center gap-1 rounded-pill bg-white/30 px-3 py-1 text-caption font-semibold">
                <Timer className="size-3.5" /> Ends in <Countdown endsAt={o.endsAt} className="tabular" />
              </span>
              {o.couponCode ? (
                <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Copy />} onClick={() => void copy(o.couponCode as string)}>
                  {o.couponCode}
                </PillButton>
              ) : null}
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
