import { config } from '../config.ts';
import { nextPtMidnight, ptDate } from '../lib/time.ts';
import type { Store } from '../store.ts';

export const YT_COSTS: Record<string, number> = {
  videos: 1,
  channels: 1,
  playlistItems: 1,
  playlists: 1,
  commentThreads: 1,
  comments: 1,
  search: 100,
};

export function quotaUsed(store: Store, key: string): { day: string; used: number; limit: number; resetsAt: number } {
  const now = store.now();
  const day = ptDate(now);
  const entry = store.state.ytQuota[key];
  const used = entry && entry.day === day ? entry.used : 0;
  return { day, used, limit: config.ytQuota, resetsAt: nextPtMidnight(now) };
}

export function chargeQuota(store: Store, key: string, units: number): boolean {
  const now = store.now();
  const day = ptDate(now);
  const entry = store.state.ytQuota[key];
  const used = entry && entry.day === day ? entry.used : 0;
  if (used + units > config.ytQuota) {
    store.state.ytQuota[key] = { day, used };
    store.touch();
    return false;
  }
  store.state.ytQuota[key] = { day, used: used + units };
  store.touch();
  return true;
}

export function resetQuota(store: Store, key?: string): void {
  if (key) delete store.state.ytQuota[key];
  else store.state.ytQuota = {};
  store.touch();
}
