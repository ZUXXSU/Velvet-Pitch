import { cn } from '@velvet/ui';
import { BadgeCheck, Crown, ShieldCheck, Sparkles, Star } from 'lucide-react';

const tiers = {
  verified: { label: 'Verified', icon: BadgeCheck, cls: 'bg-info-soft text-info' },
  trusted: { label: 'Trusted', icon: ShieldCheck, cls: 'bg-success-soft text-success' },
  top_brand: { label: 'Top Brand', icon: Crown, cls: 'bg-[linear-gradient(135deg,var(--accent-soft),color-mix(in_oklab,var(--gold)_40%,transparent))] text-on-surface' },
  rising: { label: 'Rising', icon: Sparkles, cls: 'bg-accent-soft text-accent-text' },
  pro: { label: 'Pro', icon: Star, cls: 'bg-[linear-gradient(135deg,var(--accent-soft),color-mix(in_oklab,var(--gold)_40%,transparent))] text-on-surface' },
} as const;

export type TierKey = keyof typeof tiers;

export function tierLabelOf(tier: string | null | undefined): string | null {
  return tier && tier in tiers ? tiers[tier as TierKey].label : null;
}

export function TierBadge({ tier, className }: { tier: string | null | undefined; className?: string }) {
  if (!tier || !(tier in tiers)) return null;
  const t = tiers[tier as TierKey];
  const Icon = t.icon;
  return (
    <span className={cn('pearl pop-in inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-caption font-semibold', t.cls, className)}>
      <Icon className="size-3.5" /> {t.label}
    </span>
  );
}
