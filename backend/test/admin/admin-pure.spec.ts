import { describe, expect, it } from 'vitest';
import { parseSort, trustBandFor, paiseToNumber } from '../../src/modules/admin/admin.mappers.js';
import { adminCreatorQuerySchema, campaignRequestPatchSchema } from '../../src/modules/admin/admin.schemas.js';
import { ageOn } from '../../src/modules/privacy/privacy.service.js';

describe('admin mappers', () => {
  it('parses sort against allow-list', () => {
    expect(parseSort('-followers', ['followers', 'createdAt'] as const, 'createdAt')).toEqual({ field: 'followers', dir: 'desc' });
    expect(parseSort('name', ['followers', 'createdAt'] as const, 'createdAt')).toEqual({ field: 'createdAt', dir: 'desc' });
  });

  it('derives trust band', () => {
    expect(trustBandFor(null)).toBe('unverified');
    expect(trustBandFor(85)).toBe('excellent');
    expect(trustBandFor(30)).toBe('high_risk');
    expect(trustBandFor(30, 'good')).toBe('good');
  });

  it('converts bigint paise', () => {
    expect(paiseToNumber(1234567n)).toBe(1234567);
    expect(paiseToNumber(null)).toBeUndefined();
  });
});

describe('admin schemas', () => {
  it('accepts csv and bracket list filters', () => {
    const q = adminCreatorQuerySchema.parse({ tier: 'nano,micro', 'language[]': ['hi', 'en'], premium: 'true', cityTier: '1,2' });
    expect(q.tier).toEqual(['nano', 'micro']);
    expect(q['language[]']).toEqual(['hi', 'en']);
    expect(q.premium).toBe(true);
    expect(q.cityTier).toEqual([1, 2]);
    expect(q.pageSize).toBe(20);
  });

  it('requires campaignId when request is done', () => {
    expect(campaignRequestPatchSchema.safeParse({ status: 'done' }).success).toBe(false);
    expect(campaignRequestPatchSchema.safeParse({ status: 'in_progress' }).success).toBe(true);
  });
});

describe('privacy age', () => {
  it('computes age on a date', () => {
    expect(ageOn(new Date('2008-11-25T00:00:00Z'), new Date('2026-11-24T00:00:00Z'))).toBe(17);
    expect(ageOn(new Date('2008-11-24T00:00:00Z'), new Date('2026-11-24T00:00:00Z'))).toBe(18);
  });
});
