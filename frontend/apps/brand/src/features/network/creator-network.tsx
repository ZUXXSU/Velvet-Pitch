'use client';

import { isApiError, useCityLeaderboard, useCreatorNetwork, useNetworkList, useSimilarCreators, useToggleCreatorFollow, type NetworkActor } from '@velvet/api-client';
import { useAuth } from '@velvet/web-auth';
import { CountUp, PillButton, Sheet, VelvetLoader, formatCount, toast } from '@velvet/ui';
import { Trophy, UserCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { routes } from '@/lib/routes';
import { ActorRail, ActorRow } from './actor-link';
import { AuthorStoryRing, HighlightsRow } from './highlights-row';

export function CreatorFollowButton({ handle, size = 'sm' }: { handle: string; size?: 'sm' | 'md' }) {
  const { user } = useAuth();
  const net = useCreatorNetwork(handle);
  const toggle = useToggleCreatorFollow(handle);
  if (net.data?.isSelf) return null;
  const following = net.data?.following ?? false;
  const onClick = () => {
    if (!user) {
      window.location.href = routes.login;
      return;
    }
    toggle.mutate(!following, {
      onError: (e) => toast.error(isApiError(e) && e.status === 403 ? 'Following is available to creator and brand accounts' : e),
    });
  };
  return (
    <PillButton size={size} variant={following ? 'secondary' : 'ink'} onClick={onClick} aria-pressed={following} disabled={net.isPending && !!user}>
      {following ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />}
      {following ? 'Following' : 'Follow'}
    </PillButton>
  );
}

function NetworkSheet({ handle, which, onClose }: { handle: string; which: 'followers' | 'following'; onClose: () => void }) {
  const q = useNetworkList(handle, which);
  const items: NetworkActor[] = q.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={which === 'followers' ? 'Followers' : 'Following'} size="sm">
      {q.isPending ? (
        <div className="flex justify-center py-8">
          <VelvetLoader size={40} label="Loading" />
        </div>
      ) : items.length ? (
        <div className="space-y-3">
          <ul className="stagger-in space-y-2">
            {items.map((a) => (
              <ActorRow key={`${a.kind}-${a.id}`} actor={a} onNavigate={onClose} />
            ))}
          </ul>
          {q.hasNextPage ? (
            <PillButton variant="ghost" size="sm" className="w-full" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
              Show more
            </PillButton>
          ) : null}
        </div>
      ) : (
        <p className="py-6 text-center text-body text-on-surface-variant">{which === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</p>
      )}
    </Sheet>
  );
}

export function CreatorNetworkBar({ handle, author }: { handle: string; author: NetworkActor }) {
  const net = useCreatorNetwork(handle);
  const [sheet, setSheet] = useState<'followers' | 'following' | null>(null);
  return (
    <div className="fade-up flex min-w-0 flex-wrap items-center gap-3">
      <AuthorStoryRing kind="creator" keyId={handle} author={author} />
      <button type="button" onClick={() => setSheet('followers')} className="press min-w-0 rounded-card px-2 py-1 text-left hover:bg-surface-muted/60">
        <span className="block text-title text-on-surface">{net.data ? <CountUp value={formatCount(net.data.followersCount)} /> : '–'}</span>
        <span className="block text-caption text-on-surface-variant">Followers on Velvet</span>
      </button>
      <button type="button" onClick={() => setSheet('following')} className="press min-w-0 rounded-card px-2 py-1 text-left hover:bg-surface-muted/60">
        <span className="block text-title text-on-surface">{net.data ? <CountUp value={formatCount(net.data.followingCount)} /> : '–'}</span>
        <span className="block text-caption text-on-surface-variant">Following</span>
      </button>
      <span className="flex-1" />
      <CreatorFollowButton handle={handle} />
      {sheet ? <NetworkSheet handle={handle} which={sheet} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

export function CreatorHighlights({ handle, isSelf }: { handle: string; isSelf: boolean }) {
  return <HighlightsRow kind="creator" keyId={handle} canEdit={isSelf} />;
}

export function SimilarCreators({ handle }: { handle: string }) {
  const q = useSimilarCreators(handle);
  return <ActorRail title="Similar creators" actors={q.data?.data ?? []} />;
}

export function CityRank({ handle, city }: { handle: string; city: string | null | undefined }) {
  const q = useCityLeaderboard(city);
  if (!city || !q.data) return null;
  const idx = q.data.data.findIndex((c) => c.handle === handle.toLowerCase());
  return (
    <Link href={routes.trending(city)} className="press card-solid fade-up flex items-center gap-3 rounded-card-xl p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent-text">
        <Trophy className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label font-semibold text-on-surface">{idx >= 0 ? `#${idx + 1} trending in ${city}` : `Top creators in ${city}`}</span>
        <span className="block truncate text-caption text-on-surface-variant">See the {city} leaderboard</span>
      </span>
    </Link>
  );
}
