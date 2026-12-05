const HASHTAG_RE = /(?:^|[^\p{L}\p{M}\p{N}_&])#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)/gu;
const MAX_TAG_LENGTH = 100;
const MAX_TAGS_PER_TEXT = 60;

export function normalizeTag(tag: string): string {
  return tag.normalize('NFC').replace(/^#/, '').toLocaleLowerCase('en-IN');
}

export function extractHashtags(...texts: ReadonlyArray<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    const normalized = text.normalize('NFC');
    for (const match of normalized.matchAll(HASHTAG_RE)) {
      const raw = match[1];
      if (!raw) continue;

      if (/^\p{N}+$/u.test(raw)) continue;
      const tag = normalizeTag(raw);
      if (tag.length === 0 || tag.length > MAX_TAG_LENGTH) continue;
      out.add(tag);
      if (out.size >= MAX_TAGS_PER_TEXT) return [...out];
    }
  }
  return [...out];
}

export function looksSponsored(caption: string | null | undefined): boolean {
  if (!caption) return false;
  return /(^|\s)#(ad|ads|sponsored|paidpartnership|collab|partner|gifted)\b|paid partnership/iu.test(caption);
}
