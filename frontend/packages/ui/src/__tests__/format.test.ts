import { describe, expect, it } from 'vitest';
import { daysUntil, formatCount, formatInr, formatPaise, formatPercent, initials, paiseToRupees, rupeesToPaise, titleCase } from '../lib/format';

describe('formatInr', () => {
  it('uses Indian digit grouping', () => {
    expect(formatInr(0)).toBe('₹0');
    expect(formatInr(999)).toBe('₹999');
    expect(formatInr(1000)).toBe('₹1,000');
    expect(formatInr(123456)).toBe('₹1,23,456');
    expect(formatInr(12345678)).toBe('₹1,23,45,678');
  });

  it('handles decimals, negatives and bad input', () => {
    expect(formatInr(1234.5, { decimals: true })).toBe('₹1,234.50');
    expect(formatInr(-1500)).toBe('-₹1,500');
    expect(formatInr(null)).toBe('₹0');
    expect(formatInr(undefined)).toBe('₹0');
    expect(formatInr(Number.NaN)).toBe('₹0');
  });
});

describe('formatPaise', () => {
  it('shows decimals only when paise are not whole rupees', () => {
    expect(formatPaise(150000)).toBe('₹1,500');
    expect(formatPaise(150050)).toBe('₹1,500.50');
    expect(formatPaise(null)).toBe('₹0');
  });
});

describe('rupees and paise conversion', () => {
  it('parses user input and rejects garbage', () => {
    expect(rupeesToPaise('₹1,250.50')).toBe(125050);
    expect(rupeesToPaise(10)).toBe(1000);
    expect(rupeesToPaise('')).toBeNull();
    expect(rupeesToPaise('12.345')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
    expect(paiseToRupees(2550)).toBe(25.5);
    expect(paiseToRupees(null)).toBe(0);
  });
});

describe('formatCount', () => {
  it('abbreviates with K, L and Cr', () => {
    expect(formatCount(950)).toBe('950');
    expect(formatCount(1500)).toBe('1.5K');
    expect(formatCount(100000)).toBe('1L');
    expect(formatCount(25000000)).toBe('2.5Cr');
    expect(formatCount(-2000)).toBe('-2K');
  });
});

describe('misc helpers', () => {
  it('formatPercent trims trailing zeros', () => {
    expect(formatPercent(12)).toBe('12%');
    expect(formatPercent(12.345)).toBe('12.3%');
  });

  it('initials and titleCase', () => {
    expect(initials('Asha Rao')).toBe('AR');
    expect(initials('  priya  ')).toBe('P');
    expect(initials(null)).toBe('?');
    expect(titleCase('under_review')).toBe('Under Review');
    expect(titleCase(null)).toBe('');
  });

  it('daysUntil rounds up', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(daysUntil('2026-01-04T00:00:00Z', now)).toBe(3);
    expect(daysUntil(null, now)).toBeNull();
  });
});
