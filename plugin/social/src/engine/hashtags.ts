import { GraphError } from '../lib/http.ts';
import { hashtagId } from '../lib/ids.ts';
import { DAY } from '../lib/time.ts';
import type { Store } from '../store.ts';
import type { HashtagEntry } from '../types.ts';

export const HASHTAG_LIMIT = 30;
export const HASHTAG_WINDOW_MS = 7 * DAY;

export function normalizeTag(q: string | undefined): string | null {
  if (!q) return null;
  const t = q.trim().replace(/^#+/, '').toLowerCase();
  if (!t || t.length > 100) return null;
  if (!/^[\p{L}\p{N}_]+$/u.test(t)) return null;
  return t;
}

function prune(store: Store, now: number): void {
  const before = store.state.hashtags.length;
  store.state.hashtags = store.state.hashtags.filter((h) => h.firstQueriedAt > now - HASHTAG_WINDOW_MS);
  if (store.state.hashtags.length !== before) store.touch();
}

export function windowFor(store: Store, igUserId: string): HashtagEntry[] {
  const now = store.now();
  prune(store, now);
  return store.state.hashtags.filter((h) => h.igUserId === igUserId).sort((a, b) => b.firstQueriedAt - a.firstQueriedAt);
}

export function capError(): GraphError {
  return new GraphError(400, 24, '(#24) The user has reached the limit of 30 unique hashtags queried within a rolling 7 day period.', 2207024, 'OAuthException', {
    is_transient: false,
    error_user_title: 'Hashtag search limit reached',
    error_user_msg: 'You can query a maximum of 30 unique hashtags within a 7 day period.',
  });
}

export function registerHashtag(store: Store, tag: string): string {
  const id = hashtagId(tag);
  if (store.state.hashtagNames[id] !== tag) {
    store.state.hashtagNames[id] = tag;
    store.touch();
  }
  return id;
}

export function touchHashtag(store: Store, igUserId: string, tag: string): GraphError | null {
  const now = store.now();
  const current = windowFor(store, igUserId);
  if (current.some((h) => h.tag === tag)) return null;
  if (current.length >= HASHTAG_LIMIT) return capError();
  store.state.hashtags.push({ igUserId, tag, hashtagId: registerHashtag(store, tag), firstQueriedAt: now });
  store.touch();
  return null;
}

export function prefillWindow(store: Store, igUserId: string, n = HASHTAG_LIMIT): void {
  const now = store.now();
  const current = windowFor(store, igUserId);
  let i = 1;
  while (current.length < n) {
    const tag = `prefilltag${i++}`;
    if (current.some((h) => h.tag === tag)) continue;
    const entry = { igUserId, tag, hashtagId: registerHashtag(store, tag), firstQueriedAt: now };
    store.state.hashtags.push(entry);
    current.push(entry);
  }
  store.touch();
}

export function clearWindow(store: Store, igUserId: string): void {
  store.state.hashtags = store.state.hashtags.filter((h) => h.igUserId !== igUserId);
  store.touch();
}
