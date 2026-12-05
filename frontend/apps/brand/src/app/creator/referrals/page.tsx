'use client';

import { PageHeader } from '@velvet/ui';
import { RedeemReferral } from '@/features/growth/redeem-referral';
import { ReferralView } from '@/features/growth/referral-view';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Referrals" />
      <ReferralView />
      <RedeemReferral />
    </div>
  );
}
