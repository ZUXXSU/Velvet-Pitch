'use client';

import { StoreHub } from '@/features/account/store-hub';
import { routes } from '@/lib/routes';

export default function CreatorStorePage() {
  const c = routes.creator;
  return <StoreHub audience="creator" links={{ plans: c.plans, gems: c.gems, boosts: c.boosts, referrals: c.referrals, rewards: c.rewards, credits: c.credits }} />;
}
