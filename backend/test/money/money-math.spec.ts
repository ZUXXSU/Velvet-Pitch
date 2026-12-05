import { describe, expect, it } from 'vitest';
import {
  agencyFee,
  computeTds,
  discrepancyAmounts,
  financialYear,
  fyQuarter,
  gstSplit,
  isValidGstin,
  maskPan,
  payoutBreakdown,
  payoutExpectedAt,
  splitInclusive,
  transferMode,
} from '../../src/modules/money/domain/money-math.js';
import { integerToIndianWords, paiseToWords } from '../../src/modules/money/domain/words.js';

const tds = { section: '194J', rateBps: 1000, inoperativeRateBps: 2000, thresholdPaise: 5_000_000n };

describe('financial year', () => {
  it('uses April–March in IST', () => {
    expect(financialYear(new Date('2026-03-31T18:30:00Z'))).toBe('2026-27');
    expect(financialYear(new Date('2026-03-31T18:29:00Z'))).toBe('2025-26');
    expect(financialYear(new Date('2027-01-15T00:00:00Z'))).toBe('2026-27');
    expect(fyQuarter(new Date('2026-05-01T00:00:00Z'))).toBe(1);
    expect(fyQuarter(new Date('2027-02-01T00:00:00Z'))).toBe(4);
  });
});

describe('GST', () => {
  it('splits CGST/SGST intra-state and IGST inter-state', () => {
    expect(gstSplit(100_000n, 1800, '27', '27')).toMatchObject({ cgstPaise: 9_000n, sgstPaise: 9_000n, igstPaise: 0n, gstPaise: 18_000n });
    expect(gstSplit(100_000n, 1800, '27', '29')).toMatchObject({ cgstPaise: 0n, sgstPaise: 0n, igstPaise: 18_000n });
    expect(gstSplit(100_001n, 1800, '27', '27').cgstPaise + gstSplit(100_001n, 1800, '27', '27').sgstPaise).toBe(18_000n);
  });
  it('splits GST-inclusive totals exactly', () => {
    const s = splitInclusive(118_000n, 1800);
    expect(s).toEqual({ taxablePaise: 100_000n, gstPaise: 18_000n });
    const odd = splitInclusive(1_001n, 1800);
    expect(odd.taxablePaise + odd.gstPaise).toBe(1_001n);
  });
  it('validates GSTIN checksum', () => {
    expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true);
    expect(isValidGstin('27AAPFU0939F1ZX')).toBe(false);
  });
});

describe('agency fee', () => {
  it('charges percent on paid campaigns', () => {
    expect(agencyFee('paid', { mode: 'percent', bps: 1300 }, { campaignValuePaise: 10_000_000n, creators: 5 })).toBe(1_300_000n);
  });
  it('applies flat barter fee only above the product-value threshold', () => {
    const rule = { mode: 'flat' as const, flatPaise: 150_000n, minProductValuePaise: 200_000n };
    expect(agencyFee('barter', rule, { campaignValuePaise: 0n, productValuePaise: 300_000n, creators: 4 })).toBe(600_000n);
    expect(agencyFee('barter', rule, { campaignValuePaise: 0n, productValuePaise: 100_000n, creators: 4, fallbackBps: 1000 })).toBe(40_000n);
  });
});

describe('TDS 194J', () => {
  it('is zero below the FY threshold', () => {
    expect(computeTds(4_000_000n, tds, 'operative', { basePaise: 0n, tdsPaise: 0n })).toEqual({ rateBps: 1000, tdsPaise: 0n });
  });
  it('catches up on the whole aggregate when crossing the threshold', () => {
    expect(computeTds(2_000_000n, tds, 'operative', { basePaise: 4_000_000n, tdsPaise: 0n }).tdsPaise).toBe(600_000n);
    expect(computeTds(1_000_000n, tds, 'operative', { basePaise: 6_000_000n, tdsPaise: 600_000n }).tdsPaise).toBe(100_000n);
  });
  it('uses 20% for inoperative or missing PAN', () => {
    expect(computeTds(6_000_000n, tds, 'inoperative', { basePaise: 0n, tdsPaise: 0n })).toEqual({ rateBps: 2000, tdsPaise: 1_200_000n });
    expect(computeTds(6_000_000n, tds, 'missing', { basePaise: 0n, tdsPaise: 0n }).rateBps).toBe(2000);
  });
  it('computes gross → commission → TDS → net', () => {
    const b = payoutBreakdown(10_000_000n, 1000, tds, 'operative', { basePaise: 0n, tdsPaise: 0n });
    expect(b).toEqual({ grossPaise: 10_000_000n, commissionBps: 1000, commissionPaise: 1_000_000n, tdsBps: 1000, tdsPaise: 900_000n, netPaise: 8_100_000n });
  });
});

describe('payout cycle and misc', () => {
  it('clamps the cycle to 15–30 days', () => {
    const live = new Date('2026-11-01T00:00:00Z');
    expect(payoutExpectedAt(live, 21).toISOString().slice(0, 10)).toBe('2026-11-22');
    expect(payoutExpectedAt(live, 5).toISOString().slice(0, 10)).toBe('2026-11-16');
    expect(payoutExpectedAt(live, 90).toISOString().slice(0, 10)).toBe('2026-12-01');
  });
  it('computes discrepancy penalty as 2× difference', () => {
    expect(discrepancyAmounts(3_000_000n, 4_000_000n)).toEqual({ diffPaise: 1_000_000n, creatorAdjustmentPaise: 1_000_000n, penaltyPaise: 2_000_000n });
    expect(() => discrepancyAmounts(4_000_000n, 4_000_000n)).toThrow();
  });
  it('picks IMPS up to ₹5L', () => {
    expect(transferMode(50_000_000n)).toBe('IMPS');
    expect(transferMode(50_000_001n)).toBe('NEFT');
  });
  it('masks PAN and writes Indian amounts in words', () => {
    expect(maskPan('ABCPE1234F')).toBe('ABCPE****F');
    expect(integerToIndianWords(12_34_567n)).toBe('Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven');
    expect(paiseToWords(11_800_050n)).toBe('Rupees One Lakh Eighteen Thousand and Fifty Paise Only');
  });
});
