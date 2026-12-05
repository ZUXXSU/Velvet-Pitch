import { describe, expect, it } from 'vitest';
import { parseInstagramShortcode, parsePostUrl, parseYouTubeVideoId, shortcodeToLegacyId } from '../../src/modules/intel/lib/post-url.js';

describe('parseInstagramShortcode', () => {
  it.each([
    ['https://www.instagram.com/p/C8xYz12AbCd/', 'C8xYz12AbCd', 'p'],
    ['https://instagram.com/reel/C9aBcDeFgHi/?igsh=abc', 'C9aBcDeFgHi', 'reel'],
    ['instagram.com/reels/C9aBcDeFgHi', 'C9aBcDeFgHi', 'reel'],
    ['https://www.instagram.com/tv/B1a2b3c4d5e/', 'B1a2b3c4d5e', 'tv'],
    ['https://www.instagram.com/someuser/p/C8xYz12AbCd/', 'C8xYz12AbCd', 'p'],
  ])('parses %s', (url, code, kind) => {
    expect(parseInstagramShortcode(url)).toEqual({ shortcode: code, kind });
  });

  it('rejects non-instagram and profile urls', () => {
    expect(parseInstagramShortcode('https://example.com/p/C8xYz12AbCd/')).toBeNull();
    expect(parseInstagramShortcode('https://www.instagram.com/someuser/')).toBeNull();
    expect(parseInstagramShortcode('not a url')).toBeNull();
  });
});

describe('parseYouTubeVideoId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ', 'watch'],
    ['https://youtu.be/dQw4w9WgXcQ?t=10', 'dQw4w9WgXcQ', 'watch'],
    ['https://www.youtube.com/shorts/abcdefghijk', 'abcdefghijk', 'short'],
    ['https://m.youtube.com/live/abcdefghijk', 'abcdefghijk', 'live'],
    ['https://www.youtube.com/embed/abcdefghijk', 'abcdefghijk', 'embed'],
  ])('parses %s', (url, id, kind) => {
    expect(parseYouTubeVideoId(url)).toEqual({ videoId: id, kind });
  });

  it('rejects invalid ids', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseYouTubeVideoId('https://www.youtube.com/@channel')).toBeNull();
  });
});

describe('parsePostUrl', () => {
  it('canonicalises urls', () => {
    expect(parsePostUrl('https://instagram.com/reels/C9aBcDeFgHi/')).toMatchObject({
      platform: 'instagram',
      canonicalUrl: 'https://www.instagram.com/reel/C9aBcDeFgHi/',
    });
    expect(parsePostUrl('https://youtube.com/shorts/abcdefghijk')).toMatchObject({
      platform: 'youtube',
      canonicalUrl: 'https://www.youtube.com/shorts/abcdefghijk',
    });
  });
});

describe('shortcodeToLegacyId', () => {
  it('decodes base64 alphabet big-endian', () => {
    expect(shortcodeToLegacyId('B')).toBe('1');
    expect(shortcodeToLegacyId('BA')).toBe('64');
    expect(shortcodeToLegacyId('_')).toBe('63');
  });

  it('rejects invalid characters', () => {
    expect(shortcodeToLegacyId('a$b')).toBeNull();
  });
});
