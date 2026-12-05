import type { App } from '../context.ts';
import { followersAt, observeMedia } from '../engine/growth.ts';
import { feedFor, isPersonal } from '../engine/visibility.ts';
import type { Resolver } from '../lib/http.ts';
import { graphTime } from '../lib/time.ts';
import type { Media, Persona } from '../types.ts';

export const SAMPLE_VIDEO_URL = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';

export function permalink(m: Media): string {
  return `https://www.instagram.com/${m.productType === 'REELS' ? 'reel' : 'p'}/${m.shortcode}/`;
}

export function imageUrl(seed: string, w = 1080, h = 1350): string {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;
}

export function mediaUrl(m: Media): string {
  return m.mediaType === 'VIDEO' ? SAMPLE_VIDEO_URL : imageUrl(m.shortcode);
}

export interface MediaCtx {
  context: 'owner' | 'hashtag' | 'discovery';
  version?: string | null;
}

export function publicCounts(app: App, m: Media): { likes: number; comments: number; views: number } {
  const correction = app.scenarios.take('ig.metric_correction', { personaId: m.ownerId, mediaId: m.id });
  const pct = correction ? Number(correction.params['pct'] ?? 1.5) / 100 : 0;
  const obs = observeMedia(m, app.store.now(), 'pub', pct);
  return { likes: obs.likes, comments: obs.comments, views: obs.views };
}

export function mediaResolvers(app: App, m: Media, ctx: MediaCtx): Record<string, Resolver> {
  let counts: { likes: number; comments: number; views: number } | null = null;
  const c = () => (counts ??= publicCounts(app, m));
  const owner = app.store.persona(m.ownerId);
  const omitUrl = ctx.context !== 'owner' && (m.mediaUrlOmitted || m.state === 'copyright_muted');
  const r: Record<string, Resolver> = {
    id: () => m.id,
    caption: () => m.caption,
    comments_count: () => c().comments,
    like_count: () => c().likes,
    media_type: () => m.mediaType,
    media_product_type: () => m.productType,
    media_url: () => (omitUrl ? undefined : mediaUrl(m)),
    permalink: () => permalink(m),
    timestamp: () => graphTime(m.publishedAt),
    username: () => owner?.igUsername,
    children: () =>
      m.mediaType === 'CAROUSEL_ALBUM' ? { data: Array.from({ length: m.childrenCount }, (_, i) => ({ id: `${m.id.slice(0, -2)}${String(i + 10).slice(-2)}` })) } : undefined,
  };
  if (ctx.context === 'owner') {
    Object.assign(r, {
      shortcode: () => m.shortcode,
      thumbnail_url: () => (m.mediaType === 'VIDEO' ? imageUrl(`${m.shortcode}-thumb`, 720, 1280) : undefined),
      owner: () => ({ id: owner?.igUserId }),
      is_comment_enabled: () => true,
      is_shared_to_feed: () => (m.productType === 'REELS' ? true : undefined),
      legacy_instagram_media_id: () => m.legacyPk,
      alt_text: () => (m.mediaType === 'IMAGE' ? `Photo by ${owner?.name ?? 'creator'}` : undefined),
    } satisfies Record<string, Resolver>);
  }
  if (ctx.context === 'discovery') {
    Object.assign(r, {
      view_count: () => (m.productType === 'REELS' ? c().views : undefined),
      media_product_type: () => m.productType,
    } satisfies Record<string, Resolver>);
  }
  return r;
}

export function mediaCount(app: App, p: Persona): number {
  return feedFor(app, p.id).length;
}

export function userResolvers(app: App, p: Persona, igLogin: boolean): Record<string, Resolver> {
  const now = app.store.now();
  return {
    id: () => (igLogin ? p.appScopedId : p.igUserId),
    user_id: () => p.igUserId,
    ig_id: () => Number(p.igUserId.slice(4, 14)),
    username: () => p.igUsername,
    name: () => p.name,
    account_type: () => (isPersonal(app, p) ? 'PERSONAL' : p.accountType),
    profile_picture_url: () => p.avatar,
    followers_count: () => followersAt(p, now),
    follows_count: () => p.followsCount,
    media_count: () => mediaCount(app, p),
    biography: () => p.bio,
    website: () => p.website ?? undefined,
  };
}
