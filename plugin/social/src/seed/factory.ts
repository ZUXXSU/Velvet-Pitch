import { makeCurve } from '../engine/growth.ts';
import { legacyPk, mediaGraphId, shortcodeFromPk, videoId } from '../lib/ids.ts';
import { type Rng, rngFor } from '../lib/prng.ts';
import type { Demographics, Media, MediaType, Persona, ProductType, Video, VideoPrivacy } from '../types.ts';
import { AGE_BUCKETS, AGE_PROFILE, CAPTION_LINES, CATEGORY_TAGS, CITIES, COUNTRIES_DIASPORA, FEMALE_SHARE, GLOBAL_TAGS } from './pools.ts';

export type MediaKindInput = 'post' | 'carousel' | 'reel' | 'story';

export interface NewMediaOpts {
  kind: MediaKindInput;
  publishedAt: number;
  caption?: string;
  hashtags?: string[];
  sponsored?: boolean;
  brand?: string | null;
  peakViews?: number;
  collaborators?: string[];
  aliases?: string[];
  durationSec?: number;
  extraGlobalTags?: string[];
}

function normalize(rec: Record<string, number>): Record<string, number> {
  const total = Object.values(rec).reduce((s, v) => s + v, 0);
  if (total <= 0) return rec;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) out[k] = Math.round((v / total) * 100000) / 100000;
  return out;
}

export function buildDemographics(rng: Rng, category: string, city: string, state: string): Demographics {
  const profile = AGE_PROFILE[category] ?? (AGE_PROFILE['default'] as number[]);
  const age: Record<string, number> = {};
  AGE_BUCKETS.forEach((b, i) => {
    age[b] = Math.max(0.0005, (profile[i] ?? 0.01) * rng.float(0.85, 1.15));
  });
  const f = Math.min(0.95, Math.max(0.05, (FEMALE_SHARE[category] ?? 0.5) + rng.float(-0.05, 0.05)));
  const u = rng.float(0.01, 0.03);
  const gender = { F: f * (1 - u), M: (1 - f) * (1 - u), U: u };
  const inShare = rng.float(0.8, 0.9);
  const country: Record<string, number> = { IN: inShare };
  let rest = 1 - inShare;
  COUNTRIES_DIASPORA.forEach((c, i) => {
    const share = i === COUNTRIES_DIASPORA.length - 1 ? rest : rest * rng.float(0.12, 0.3);
    country[c] = Math.max(0.00005, share);
    rest -= share;
  });
  const cityRec: Record<string, number> = {};
  for (const c of CITIES) {
    let w = c.weight * rng.float(0.7, 1.3);
    if (c.city === city) w *= 6;
    else if (c.state === state) w *= 2.2;
    cityRec[`${c.city}, ${c.state}`] = w;
  }
  if (!cityRec[`${city}, ${state}`]) cityRec[`${city}, ${state}`] = 40;
  const cityNorm = normalize(cityRec);
  for (const k of Object.keys(cityNorm)) cityNorm[k] = Math.round((cityNorm[k] as number) * inShare * 0.62 * 100000) / 100000;
  return { age: normalize(age), gender: normalize(gender), country: normalize(country), city: cityNorm };
}

export function defaultHashtags(rng: Rng, category: string, extraGlobal: string[] = []): string[] {
  const pool = CATEGORY_TAGS[category] ?? CATEGORY_TAGS['lifestyle'] ?? [];
  const tags = rng.pickN(pool, rng.int(3, 6));
  const globals = [...GLOBAL_TAGS, ...extraGlobal];
  if (rng.chance(0.35)) tags.push(rng.pick(globals));
  if (rng.chance(0.12)) tags.push(rng.pick(globals));
  return [...new Set(tags)];
}

export function brandHandle(brand: string): string {
  return brand.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function buildMedia(p: Persona, seq: number | string, o: NewMediaOpts): Media {
  const rng = rngFor('media', p.id, seq);
  let mediaType: MediaType = 'IMAGE';
  let productType: ProductType = 'FEED';
  let durationSec: number | null = null;
  let childrenCount = 0;
  if (o.kind === 'carousel') {
    mediaType = 'CAROUSEL_ALBUM';
    childrenCount = rng.int(2, 10);
  } else if (o.kind === 'reel') {
    mediaType = 'VIDEO';
    productType = 'REELS';
    durationSec = o.durationSec ?? rng.int(7, 90);
  } else if (o.kind === 'story') {
    productType = 'STORY';
    if (rng.chance(0.45)) {
      mediaType = 'VIDEO';
      durationSec = o.durationSec ?? rng.int(5, 15);
    }
  }
  const sponsored = o.sponsored ?? false;
  const hashtags = (o.hashtags ?? defaultHashtags(rng, p.category, o.extraGlobalTags)).map((t) => t.replace(/^#/, '').toLowerCase());
  const line = rng.pick(CAPTION_LINES[p.category] ?? CAPTION_LINES['lifestyle'] ?? ['New post']);
  const brandPart = sponsored && o.brand ? ` #ad @${brandHandle(o.brand)}` : '';
  const caption = o.caption ?? `${line}${brandPart}\n\n${hashtags.map((t) => `#${t}`).join(' ')}`;
  const pk = legacyPk(rng, o.publishedAt);
  return {
    id: mediaGraphId(rng),
    shortcode: shortcodeFromPk(pk),
    aliases: o.aliases ?? [],
    legacyPk: pk,
    ownerId: p.id,
    collaborators: o.collaborators ?? [],
    mediaType,
    productType,
    caption,
    hashtags,
    publishedAt: o.publishedAt,
    durationSec,
    childrenCount,
    state: 'live',
    sponsored,
    brand: o.brand ?? null,
    mediaUrlOmitted: productType === 'REELS' && rng.chance(0.05),
    curve: makeCurve(rng, {
      avgViews: p.avgViews,
      kind: productType,
      category: p.category,
      er: p.er,
      followers: p.followersBase,
      sponsored,
      ...(o.peakViews !== undefined ? { peakOverride: o.peakViews } : {}),
    }),
    overrides: {},
    hw: {},
  };
}

export interface NewVideoOpts {
  short: boolean;
  publishedAt: number;
  title?: string;
  description?: string;
  tags?: string[];
  sponsored?: boolean;
  brand?: string | null;
  peakViews?: number;
  aliases?: string[];
  durationSec?: number;
  privacy?: VideoPrivacy;
}

export function buildVideo(p: Persona, seq: number | string, o: NewVideoOpts): Video {
  const rng = rngFor('video', p.id, seq);
  const line = rng.pick(CAPTION_LINES[p.category] ?? CAPTION_LINES['lifestyle'] ?? ['New video']);
  const tags = o.tags ?? rng.pickN(CATEGORY_TAGS[p.category] ?? [], rng.int(3, 8));
  const durationSec = o.durationSec ?? (o.short ? rng.int(12, 59) : rng.int(240, 1500));
  const sponsored = o.sponsored ?? false;
  return {
    id: videoId(rng),
    aliases: o.aliases ?? [],
    channelPersonaId: p.id,
    title: o.title ?? (o.short ? `${line} #shorts` : `${line} | ${p.name}`),
    description: o.description ?? `${line}.${sponsored && o.brand ? ` Sponsored by ${o.brand}.` : ''}\n\n${tags.map((t) => `#${t}`).join(' ')}`,
    tags,
    publishedAt: o.publishedAt,
    durationSec,
    isShort: o.short,
    privacy: o.privacy ?? 'public',
    sponsored,
    curve: makeCurve(rng, {
      avgViews: p.avgViews,
      kind: o.short ? 'SHORT' : 'LONG',
      category: p.category,
      er: p.er,
      followers: p.followersBase,
      sponsored,
      ...(o.peakViews !== undefined ? { peakOverride: o.peakViews } : {}),
    }),
    overrides: {},
    hw: {},
  };
}
