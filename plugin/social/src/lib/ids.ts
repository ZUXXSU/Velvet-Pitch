import { ALNUM, B64URL, type Rng, rngFor, secureString } from './prng.ts';

const IG_EPOCH_MS = 1314220021721;

export function igUserId(rng: Rng): string {
  return `1784${rng.digits(13, false)}`;
}

export function appScopedId(rng: Rng): string {
  return `2${rng.digits(16, false)}`;
}

export function mediaGraphId(rng: Rng): string {
  return `18${rng.int(0, 1)}${rng.digits(15, false)}`;
}

export function legacyPk(rng: Rng, publishedAtMs: number): string {
  const ms = BigInt(Math.max(0, Math.floor(publishedAtMs - IG_EPOCH_MS)));
  const shard = BigInt(rng.int(0, 8388607));
  return ((ms << 23n) | shard).toString();
}

export function shortcodeFromPk(pk: string): string {
  let n = BigInt(pk);
  if (n === 0n) return 'A';
  let out = '';
  while (n > 0n) {
    out = B64URL[Number(n % 64n)] + out;
    n /= 64n;
  }
  return out;
}

export function pkFromShortcode(code: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(code) || code.length > 12) return null;
  let n = 0n;
  for (const ch of code) n = n * 64n + BigInt(B64URL.indexOf(ch));
  return n.toString();
}

export function channelId(rng: Rng): string {
  return `UC${rng.chars(22, B64URL)}`;
}

export function videoId(rng: Rng): string {
  return rng.chars(11, B64URL);
}

export function pageId(rng: Rng): string {
  return `1${rng.digits(14, false)}`;
}

export function fbUserId(rng: Rng): string {
  return `10${rng.digits(13, false)}`;
}

export function googleSub(rng: Rng): string {
  return `1${rng.digits(20, false)}`;
}

export function hashtagId(tag: string): string {
  return `178415${rngFor('hashtag', tag).digits(11, false)}`;
}

export function fbtraceId(): string {
  return secureString(11, ALNUM);
}

export function etag(...parts: Array<string | number>): string {
  return rngFor('etag', ...parts).chars(27, B64URL);
}

export function igToken(): string {
  return `IGAA${secureString(150, ALNUM)}`;
}

export function fbToken(): string {
  return `EAA${secureString(180, ALNUM)}`;
}

export function igCode(): string {
  return `AQ${secureString(140, B64URL)}`;
}

export function googleCode(): string {
  return `4/0A${secureString(70, B64URL)}`;
}

export function googleAccessToken(): string {
  return `ya29.a0${secureString(160, B64URL)}`;
}

export function googleServiceAccessToken(): string {
  return `ya29.c.${secureString(180, B64URL)}`;
}

export function googleRefreshToken(): string {
  return `1//0g${secureString(96, B64URL)}`;
}

export function cursor(value: string): string {
  return Buffer.from(`c:${value}`, 'utf8').toString('base64url');
}

export function decodeCursor(c: string | undefined): string | null {
  if (!c) return null;
  try {
    const s = Buffer.from(c, 'base64url').toString('utf8');
    return s.startsWith('c:') ? s.slice(2) : null;
  } catch {
    return null;
  }
}

export function ytPageToken(offset: number): string {
  return `C${Buffer.from(`o:${offset}`, 'utf8').toString('base64url')}`;
}

export function decodeYtPageToken(t: string | undefined): number | null {
  if (!t || !t.startsWith('C')) return null;
  try {
    const s = Buffer.from(t.slice(1), 'base64url').toString('utf8');
    if (!s.startsWith('o:')) return null;
    const n = Number(s.slice(2));
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}
