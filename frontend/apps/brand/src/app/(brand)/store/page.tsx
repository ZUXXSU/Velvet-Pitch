'use client';

import { StoreHub } from '@/features/account/store-hub';
import { routes } from '@/lib/routes';

export default function StorePage() {
  return <StoreHub audience="brand" links={{ plans: routes.plans, gems: routes.gems, boosts: routes.boosts, referrals: routes.referrals, rewards: routes.rewards }} />;
}
