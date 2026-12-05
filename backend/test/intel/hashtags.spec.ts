import { describe, expect, it } from 'vitest';
import { extractHashtags, looksSponsored, normalizeTag } from '../../src/modules/intel/lib/hashtags.js';

describe('extractHashtags', () => {
  it('extracts, lowercases and dedupes', () => {
    expect(extractHashtags('Loving this #SkinCare routine #skincare #GlowUp!')).toEqual(['skincare', 'glowup']);
  });

  it('keeps Indic scripts with combining marks', () => {
    expect(extractHashtags('नया लुक #फैशन #दिवाली2026')).toEqual(['फैशन', 'दिवाली2026']);
  });

  it('ignores numeric-only tags, urls fragments and emails', () => {
    expect(extractHashtags('#1 rank https://x.com/a#section mail a&#b')).toEqual([]);
  });

  it('merges multiple texts', () => {
    expect(extractHashtags('#a_b title', null, 'desc #C_d')).toEqual(['a_b', 'c_d']);
  });

  it('normalizes tags', () => {
    expect(normalizeTag('#Fashion')).toBe('fashion');
  });
});

describe('looksSponsored', () => {
  it('detects disclosure tags', () => {
    expect(looksSponsored('New drop #ad')).toBe(true);
    expect(looksSponsored('Paid partnership with brand')).toBe(true);
    expect(looksSponsored('just a day out #adventure')).toBe(false);
  });
});
