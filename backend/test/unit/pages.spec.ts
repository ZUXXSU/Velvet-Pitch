import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, slugify } from '../../src/modules/marketplace/pages/pages.service.js';
import { feedQuerySchema, pageCreateBodySchema, pageSlugSchema, searchQuerySchema } from '../../src/modules/marketplace/pages/pages.schemas.js';

describe('brand pages helpers', () => {
  it('slugifies names into url-safe handles', () => {
    expect(slugify('Kaya Cosmetics')).toBe('kaya-cosmetics');
    expect(slugify('  Fit & Ride!! ')).toBe('fit-ride');
    expect(slugify('X')).toBe('x-page');
    expect(slugify('@@@')).toBe('brand-page');
    expect(slugify('a'.repeat(80)).length).toBeLessThanOrEqual(50);
  });

  it('round-trips feed cursors', () => {
    const id = '0190f0f0-0000-7000-8000-000000000001';
    expect(decodeCursor(encodeCursor(57.1234, id))).toEqual({ score: 57.1234, id });
    expect(decodeCursor(encodeCursor(-980, id))).toEqual({ score: -980, id });
    expect(decodeCursor(undefined)).toBeNull();
  });

  it('rejects tampered cursors', () => {
    expect(() => decodeCursor('bm90LWEtY3Vyc29y')).toThrow();
    expect(() => decodeCursor(Buffer.from('garbage|1').toString('base64url'))).toThrow();
  });

  it('validates slugs and create bodies', () => {
    expect(pageSlugSchema.safeParse('good-slug-1').success).toBe(true);
    expect(pageSlugSchema.safeParse('Bad Slug').success).toBe(false);
    expect(pageSlugSchema.safeParse('-bad').success).toBe(false);
    expect(pageCreateBodySchema.safeParse({ name: 'Glow', categoryKey: 'beauty', socials: { tiktok: 'x' } }).success).toBe(false);
    expect(pageCreateBodySchema.safeParse({ name: 'Glow', categoryKey: 'beauty', website: 'not a url' }).success).toBe(false);
    expect(pageCreateBodySchema.safeParse({ name: 'Glow', categoryKey: 'beauty', socials: { instagram: '@glow' } }).success).toBe(true);
  });

  it('applies feed and search defaults and limits', () => {
    expect(feedQuerySchema.parse({}).limit).toBe(20);
    expect(feedQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(searchQuerySchema.parse({ q: 'kaya' })).toEqual({ q: 'kaya', type: 'all', limit: 10 });
    expect(searchQuerySchema.safeParse({ q: '' }).success).toBe(false);
  });
});

describe('analytics query', () => {
  it('defaults to 30d and rejects unknown ranges', async () => {
    const { analyticsQuerySchema } = await import('../../src/modules/marketplace/pages/analytics.service.js');
    expect(analyticsQuerySchema.parse({})).toEqual({ range: '30d' });
    expect(analyticsQuerySchema.safeParse({ range: '1y' }).success).toBe(false);
  });
});
