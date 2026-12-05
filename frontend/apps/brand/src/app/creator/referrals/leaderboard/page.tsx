'use client';

import { PageHeader } from '@velvet/ui';
import { ReferralLeaderboard } from '@/features/growthpush/referral-leaderboard';
import { routes } from '@/lib/routes';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Referral leaderboard" subtitle="This month's top referrers win gems." />
      <ReferralLeaderboard referralsHref={routes.creator.referrals} />
    </div>
  );
}
