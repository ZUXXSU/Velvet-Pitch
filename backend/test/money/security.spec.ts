import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { documentContainsUnmaskedAadhaar, findUnmaskedAadhaar, last4FromMasked, verhoeffValid } from '../../src/modules/money/domain/aadhaar.js';
import { verifyCashfreeWebhook, verifyRazorpayCheckout, verifyRazorpayWebhook } from '../../src/modules/money/domain/signatures.js';
import { canTransitionInvoice, canTransitionOrder, canTransitionPayout, mapCashfreeTransferStatus, mapRazorpayxPayoutStatus } from '../../src/modules/money/domain/state-machines.js';
import { nameMatchScore } from '../../src/modules/money/domain/name-match.js';
import { csvEscape, sanitizeCell } from '../../src/modules/money/domain/csv.js';

function verhoeffDigit(base: string): string {
  for (let d = 0; d < 10; d++) if (verhoeffValid(base + d)) return String(d);
  throw new Error('no check digit');
}

describe('Aadhaar guard', () => {
  const full = `23456789012`.slice(0, 11);
  const number = full + verhoeffDigit(full);
  it('detects unmasked numbers in any common grouping', () => {
    expect(findUnmaskedAadhaar(`Aadhaar: ${number}`)).toEqual([number]);
    expect(findUnmaskedAadhaar(`${number.slice(0, 4)} ${number.slice(4, 8)} ${number.slice(8)}`)).toEqual([number]);
    expect(documentContainsUnmaskedAadhaar(Buffer.from(`%PDF-1.7 BT (${number.slice(0, 4)}-${number.slice(4, 8)}-${number.slice(8)}) Tj ET`, 'latin1'))).toBe(true);
  });
  it('accepts masked documents', () => {
    expect(findUnmaskedAadhaar('XXXX XXXX 1234')).toEqual([]);
    expect(documentContainsUnmaskedAadhaar(Buffer.from('Masked Aadhaar xxxxxxxx9012'))).toBe(false);
    expect(last4FromMasked('xxxxxxxx9012')).toBe('9012');
  });
  it('ignores 12-digit numbers that fail Verhoeff', () => {
    const bad = number.slice(0, 11) + String((Number(number[11]) + 1) % 10);
    expect(findUnmaskedAadhaar(bad)).toEqual([]);
  });
});

describe('signatures', () => {
  const body = Buffer.from('{"event":"payment.captured"}');
  it('verifies Razorpay webhook HMAC over the raw body', () => {
    const sig = createHmac('sha256', 'whsec').update(body).digest('hex');
    expect(verifyRazorpayWebhook(body, sig, 'whsec')).toBe(true);
    expect(verifyRazorpayWebhook(body, sig, 'other')).toBe(false);
    expect(verifyRazorpayWebhook(Buffer.from('{"event":"x"}'), sig, 'whsec')).toBe(false);
  });
  it('verifies Razorpay checkout order|payment signature', () => {
    const sig = createHmac('sha256', 'keysecret').update('order_1|pay_1').digest('hex');
    expect(verifyRazorpayCheckout('order_1', 'pay_1', sig, 'keysecret')).toBe(true);
    expect(verifyRazorpayCheckout('order_1', 'pay_2', sig, 'keysecret')).toBe(false);
  });
  it('verifies Cashfree timestamp+body base64 signature with replay window', () => {
    const now = Date.now();
    const ts = String(now);
    const sig = createHmac('sha256', 'cfsecret').update(ts + body.toString()).digest('base64');
    expect(verifyCashfreeWebhook(body, sig, ts, 'cfsecret', 300, now)).toBe(true);
    expect(verifyCashfreeWebhook(body, sig, ts, 'cfsecret', 300, now + 600_000)).toBe(false);
    expect(verifyCashfreeWebhook(body, sig, String(now + 1), 'cfsecret', 300, now)).toBe(false);
  });
});

describe('forward-only transitions', () => {
  it('never moves payouts backwards from provider events', () => {
    expect(canTransitionPayout('processing', 'paid')).toBe(true);
    expect(canTransitionPayout('paid', 'processing')).toBe(false);
    expect(canTransitionPayout('paid', 'reversed')).toBe(true);
    expect(canTransitionPayout('failed', 'queued')).toBe(false);
    expect(canTransitionPayout('failed', 'queued', false)).toBe(true);
  });
  it('keeps invoices and orders monotonic', () => {
    expect(canTransitionInvoice('pending', 'paid')).toBe(true);
    expect(canTransitionInvoice('paid', 'pending')).toBe(false);
    expect(canTransitionOrder('paid', 'failed')).toBe(false);
    expect(canTransitionOrder('failed', 'paid')).toBe(true);
  });
  it('maps provider payout statuses', () => {
    expect(mapRazorpayxPayoutStatus('processed')).toBe('paid');
    expect(mapRazorpayxPayoutStatus('rejected')).toBe('failed');
    expect(mapCashfreeTransferStatus('SUCCESS')).toBe('paid');
    expect(mapCashfreeTransferStatus('REVERSED')).toBe('reversed');
  });
});

describe('name match and CSV safety', () => {
  it('tolerates order, case, honorifics and initials', () => {
    expect(nameMatchScore('RAHUL KUMAR SHARMA', 'Rahul Sharma')).toBeGreaterThanOrEqual(0.8);
    expect(nameMatchScore('Mr. Sharma Rahul', 'rahul sharma')).toBeGreaterThanOrEqual(0.8);
    expect(nameMatchScore('Priya Nair', 'Rahul Sharma')).toBeLessThan(0.5);
  });
  it('neutralises spreadsheet formulas', () => {
    expect(sanitizeCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
  });
});
