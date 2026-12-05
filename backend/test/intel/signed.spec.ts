import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseMetaSignedRequest, signState, verifyState } from '../../src/modules/intel/lib/signed.js';

describe('OAuth state', () => {
  const secret = 'test-secret';

  it('round-trips', () => {
    const s = signState({ p: 'instagram', c: 'creator-1', u: 'user-1', r: 'app' }, secret);
    expect(verifyState(s, secret)).toMatchObject({ p: 'instagram', c: 'creator-1', u: 'user-1', r: 'app' });
  });

  it('rejects tampering, wrong secret and expiry', () => {
    const s = signState({ p: 'youtube', c: 'c', u: 'u', r: 'web' }, secret, 60, 0);
    expect(verifyState(s, secret, 30_000)).not.toBeNull();
    expect(verifyState(s, secret, 120_000)).toBeNull();
    expect(verifyState(s, 'other', 30_000)).toBeNull();
    const [body, sig] = s.split('.');
    expect(verifyState(`${body}x.${sig}`, secret, 30_000)).toBeNull();
  });
});

describe('Meta signed_request', () => {
  const secret = 'app-secret';
  const make = (payload: object, key = secret) => {
    const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', key).update(p).digest('base64url');
    return `${sig}.${p}`;
  };

  it('verifies a valid request', () => {
    const r = parseMetaSignedRequest(make({ algorithm: 'HMAC-SHA256', user_id: 12345, issued_at: Math.floor(Date.now() / 1000) }), [secret]);
    expect(r?.user_id).toBe('12345');
  });

  it('rejects expired and stale requests', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(parseMetaSignedRequest(make({ algorithm: 'HMAC-SHA256', user_id: '1', issued_at: now - 7 * 86400, expires: now - 86400 }), [secret])).toBeNull();
    expect(parseMetaSignedRequest(make({ algorithm: 'HMAC-SHA256', user_id: '1', issued_at: now - 7 * 86400 }), [secret])).toBeNull();
    expect(parseMetaSignedRequest(make({ algorithm: 'HMAC-SHA256', user_id: '1', issued_at: now - 60, expires: now + 600 }), [secret])?.user_id).toBe('1');
  });

  it('accepts any configured secret and rejects bad signatures', () => {
    const sr = make({ algorithm: 'HMAC-SHA256', user_id: '9' }, 'second');
    expect(parseMetaSignedRequest(sr, [secret, 'second'])?.user_id).toBe('9');
    expect(parseMetaSignedRequest(sr, [secret])).toBeNull();
    expect(parseMetaSignedRequest(make({ algorithm: 'NONE', user_id: '9' }), [secret])).toBeNull();
    expect(parseMetaSignedRequest('garbage', [secret])).toBeNull();
  });
});
