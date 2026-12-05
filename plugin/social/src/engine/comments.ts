import { rngFor } from '../lib/prng.ts';
import { HOUR } from '../lib/time.ts';
import { COMMENT_TEXTS } from '../seed/pools.ts';
import type { Persona } from '../types.ts';

export interface FakeComment {
  id: string;
  text: string;
  timestamp: number;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  likeCount: number;
}

export function fakeComments(parentId: string, publishedAt: number, now: number, total: number, limit: number, pool: Persona[]): FakeComment[] {
  const n = Math.max(0, Math.min(total, limit));
  const out: FakeComment[] = [];
  const span = Math.max(HOUR, now - publishedAt);
  for (let i = 0; i < n; i++) {
    const rng = rngFor('comment', parentId, i);
    const author = pool.length > 0 ? rng.pick(pool) : null;
    const offset = Math.pow(rng.next(), 2.5) * span;
    out.push({
      id: `17${rng.digits(15, false)}`,
      text: rng.pick(COMMENT_TEXTS),
      timestamp: Math.min(now, publishedAt + offset),
      authorId: author?.igUserId ?? `1784${rng.digits(13, false)}`,
      authorName: author?.name ?? 'Viewer',
      authorUsername: author?.igUsername ?? `viewer${rng.int(100, 999)}`,
      authorAvatar: author?.avatar ?? `https://i.pravatar.cc/100?u=${i}`,
      likeCount: rng.int(0, 120),
    });
  }
  return out.sort((a, b) => b.timestamp - a.timestamp);
}
