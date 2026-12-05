import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { ScenarioRegistry, VirtualClock, extractOtp, hmacBase64, hmacHex, maskTail, parseDuration, redact, renderTemplate, safeEqual, toE164, toMsisdn, verifyHmacHex } from '../shared/dist/index.js';

describe('shared crypto', () => {
  it('hmacHex and hmacBase64 equal node:crypto and match the backend signature helpers', () => {
    const body = '{"entity":"event","event":"payment.captured"}';
    assert.equal(hmacHex('secret', body), createHmac('sha256', 'secret').update(body).digest('hex'));
    assert.equal(hmacBase64('secret', `1700000000000${body}`), createHmac('sha256', 'secret').update(`1700000000000${body}`).digest('base64'));
  });

  it('safeEqual and verifyHmacHex reject mismatches and length differences', () => {
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abd'), false);
    assert.equal(safeEqual('abc', 'abcd'), false);
    const sig = hmacHex('k', 'payload');
    assert.equal(verifyHmacHex('k', 'payload', sig), true);
    assert.equal(verifyHmacHex('k', 'payload', undefined), false);
    assert.equal(verifyHmacHex('k', 'payload2', sig), false);
  });
});

describe('shared text helpers', () => {
  it('extractOtp finds 4 to 8 digit codes and ignores longer numbers', () => {
    assert.equal(extractOtp('Your OTP is 482913. Valid 5 min'), '482913');
    assert.equal(extractOtp('call 919876543210 now'), undefined);
    assert.equal(extractOtp(undefined), undefined);
  });

  it('toE164 and toMsisdn normalise Indian numbers and lowercase emails', () => {
    assert.equal(toE164('98765 43210'), '+919876543210');
    assert.equal(toE164('09876543210'), '+919876543210');
    assert.equal(toE164('+91 98765-43210'), '+919876543210');
    assert.equal(toE164('Foo@Example.com'), 'foo@example.com');
    assert.equal(toMsisdn('9876543210'), '919876543210');
  });

  it('renderTemplate supports MSG91 ##var## and WhatsApp {{n}} syntax; maskTail masks', () => {
    assert.equal(renderTemplate('Code ##OTP## and {{1}}', { OTP: '1234', 1: 'x' }), 'Code 1234 and x');
    assert.equal(maskTail('1234567890', 4), 'XXXXXX7890');
  });
});

describe('shared clock', () => {
  it('advance and reset behave', () => {
    const c = new VirtualClock();
    const t0 = c.now();
    c.advance(60_000);
    assert.ok(c.now() - t0 >= 60_000);
    c.reset();
    assert.ok(Math.abs(c.now() - Date.now()) < 50);
  });

  it('parseDuration understands ms, s, m and caps at max', () => {
    assert.equal(parseDuration('250ms'), 250);
    assert.equal(parseDuration('5s'), 5000);
    assert.equal(parseDuration('2m', 0, 600_000), 120_000);
    assert.equal(parseDuration('1h', 7), 7);
    assert.equal(parseDuration('99m'), 30_000);
    assert.equal(parseDuration(undefined, 11), 11);
  });
});

describe('shared scenario registry', () => {
  it('registers common ids, rejects unknown ids, supports targets and times', () => {
    const r = new ScenarioRegistry([{ id: 'custom', description: 'x' }]);
    assert.ok(r.definitions().some((d) => d.id === 'rate_limited'));
    assert.throws(() => r.set({ id: 'nope' }), /unknown scenario/);
    r.set({ id: 'custom', times: 2 });
    assert.ok(r.take('custom'));
    assert.ok(r.take('custom'));
    assert.equal(r.take('custom'), undefined);
    r.set({ id: 'rate_limited', target: '+919800000000' });
    assert.ok(r.has('rate_limited', '+919800000000'));
    assert.equal(r.has('rate_limited', '+919800000001'), false);
    assert.equal(r.clear('rate_limited'), 1);
    r.set({ id: 'unavailable' });
    r.reset();
    assert.equal(r.list().length, 0);
  });
});

describe('shared redaction', () => {
  it('redacts secret-looking headers and fields', () => {
    const out = redact({ authorization: 'Bearer abc', 'x-api-key': 'k', apikey: 'k2', password: 'p', name: 'ok' }) as Record<string, unknown>;
    assert.notEqual(out.authorization, 'Bearer abc');
    assert.notEqual(out.password, 'p');
    assert.equal(out.name, 'ok');
  });
});
