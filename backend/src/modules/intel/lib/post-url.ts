export type ParsedPostUrl =
  | { platform: 'instagram'; shortcode: string; kind: 'p' | 'reel' | 'tv'; canonicalUrl: string }
  | { platform: 'youtube'; videoId: string; kind: 'watch' | 'short' | 'live' | 'embed'; canonicalUrl: string };

const IG_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com', 'instagr.am', 'www.instagr.am']);
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be']);
const IG_SHORTCODE = /^[A-Za-z0-9_-]{5,64}$/;
const YT_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

export function parseInstagramShortcode(input: string): { shortcode: string; kind: 'p' | 'reel' | 'tv' } | null {
  const url = toUrl(input);
  if (!url || !IG_HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split('/').filter(Boolean);

  for (let i = 0; i < parts.length - 1; i++) {
    const seg = (parts[i] ?? '').toLowerCase();
    const code = parts[i + 1] ?? '';
    if ((seg === 'p' || seg === 'reel' || seg === 'reels' || seg === 'tv') && IG_SHORTCODE.test(code)) {
      const kind = seg === 'reels' ? 'reel' : (seg as 'p' | 'reel' | 'tv');
      return { shortcode: code, kind };
    }
  }
  return null;
}

export function parseYouTubeVideoId(input: string): { videoId: string; kind: 'watch' | 'short' | 'live' | 'embed' } | null {
  const url = toUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (!YT_HOSTS.has(host)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = parts[0] ?? '';
    return YT_VIDEO_ID.test(id) ? { videoId: id, kind: 'watch' } : null;
  }
  const v = url.searchParams.get('v');
  if ((parts[0] === 'watch' || parts.length === 0) && v && YT_VIDEO_ID.test(v)) return { videoId: v, kind: 'watch' };
  const map: Record<string, 'short' | 'live' | 'embed'> = { shorts: 'short', live: 'live', embed: 'embed', v: 'embed' };
  const first = parts[0] ?? '';
  const kind = map[first];
  const id = parts[1] ?? '';
  if (kind && YT_VIDEO_ID.test(id)) return { videoId: id, kind };
  return null;
}

export function parsePostUrl(input: string): ParsedPostUrl | null {
  const ig = parseInstagramShortcode(input);
  if (ig) {
    return {
      platform: 'instagram',
      shortcode: ig.shortcode,
      kind: ig.kind,
      canonicalUrl: `https://www.instagram.com/${ig.kind}/${ig.shortcode}/`,
    };
  }
  const yt = parseYouTubeVideoId(input);
  if (yt) {
    const canonicalUrl =
      yt.kind === 'short' ? `https://www.youtube.com/shorts/${yt.videoId}` : `https://www.youtube.com/watch?v=${yt.videoId}`;
    return { platform: 'youtube', videoId: yt.videoId, kind: yt.kind, canonicalUrl };
  }
  return null;
}

const IG_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function shortcodeToLegacyId(shortcode: string): string | null {
  const code = shortcode.length > 11 ? shortcode.slice(0, 11) : shortcode;
  let id = 0n;
  for (const ch of code) {
    const idx = IG_ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    id = id * 64n + BigInt(idx);
  }
  return id.toString();
}
