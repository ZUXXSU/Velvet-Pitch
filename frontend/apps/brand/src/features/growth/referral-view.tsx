'use client';

import { useReferral } from '@velvet/api-client';
import { CountUp, ErrorState, GlassCard, PillButton, PillInput, SkeletonCard, StatTile, toast } from '@velvet/ui';
import { Copy, Gift, Share2, UserPlus, Users } from 'lucide-react';

export function shareText(link: string): string {
  return `Join me on Velvet Pitch and get 50 bonus gems ✦ ${link}`;
}

export function ReferralView() {
  const q = useReferral();
  if (q.isPending) return <SkeletonCard lines={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const r = q.data;
  const copy = async (v: string) => {
    try {
      await navigator.clipboard.writeText(v);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy');
    }
  };
  const share = async () => {
    if (navigator.share) await navigator.share({ title: 'Velvet Pitch', text: shareText(r.link), url: r.link }).catch(() => undefined);
    else await copy(shareText(r.link));
  };
  return (
    <div className="space-y-5">
      <GlassCard radius="xl" padding="lg" className="glass-rose fade-up relative space-y-4 overflow-hidden">
        <div className="glitter pointer-events-none absolute inset-0 opacity-60" />
        <p className="inline-flex items-center gap-2 text-label font-semibold">
          <Gift className="size-4" /> Give 50 gems, get 100
        </p>
        <p className="font-display text-h1">Invite friends to Velvet Pitch</p>
        <p className="text-body opacity-85">They get 50 bonus gems when they join. You get 100 after their first application or campaign.</p>
        <PillInput
          aria-label="Your referral link"
          readOnly
          value={r.link}
          trailing={
            <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<Copy />} onClick={() => void copy(r.link)}>
              Copy
            </PillButton>
          }
        />
        <div className="flex flex-wrap items-center gap-3">
          <span className="pearl rounded-pill bg-white/30 px-4 py-2 font-semibold tracking-widest">{r.code}</span>
          <PillButton variant="secondary" size="md" trailingIcon={<Share2 />} onClick={() => void share()}>
            Share
          </PillButton>
        </div>
      </GlassCard>
      <div className="stagger-in grid grid-cols-3 gap-3">
        <StatTile icon={<UserPlus />} label="Invited" value={<CountUp value={r.invited} />} />
        <StatTile icon={<Users />} tone="success" label="Rewarded" value={<CountUp value={r.rewarded} />} />
        <StatTile icon={<Gift />} tone="warning" label="Pending gems" value={<CountUp value={r.pendingRewards} />} />
      </div>
    </div>
  );
}
