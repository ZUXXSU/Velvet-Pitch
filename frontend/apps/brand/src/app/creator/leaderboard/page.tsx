'use client';

import { PageHeader } from '@velvet/ui';
import { LeaderboardView } from '@/features/growth/leaderboard-view';

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader align="start" title="Leaderboard" subtitle="Top creators by completed collabs and ratings." />
      <LeaderboardView />
    </div>
  );
}
