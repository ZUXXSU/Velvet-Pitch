import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { scrubPii } from '../../src/common/mask.js';
import { REDACT_PATHS } from '../../src/common/logging/logger.config.js';

function capture(fn: (log: pino.Logger) => void): string {
  const chunks: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(chunk.toString());
      cb();
    },
  });
  fn(pino({ redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } }, sink));
  return chunks.join('');
}

describe('log redaction', () => {
  it('hides credentials, contact details and KYC identifiers in nested payloads', () => {
    const out = capture((log) =>
      log.info(
        {
          user: { email: 'person@example.com', phone: '+919876543210', password: 'Sup3r#Secret' },
          kyc: { pan: 'ABCPV1234D', accountNumber: '388108022658', ifsc: 'ICIC0000009', gstin: '29AAICP2912R1ZR', aadhaar: '123412341234' },
          auth: { accessToken: 'tok-a', refreshToken: 'tok-r', mfaToken: 'tok-m', idToken: 'tok-i', otp: '123456', code: '654321' },
          req: { headers: { authorization: 'Bearer abc', cookie: 'sid=1' } },
        },
        'sample',
      ),
    );
    for (const secret of ['person@example.com', '+919876543210', 'Sup3r#Secret', 'ABCPV1234D', '388108022658', 'ICIC0000009', '29AAICP2912R1ZR', '123412341234', 'tok-a', 'tok-r', 'tok-m', 'tok-i', '123456', '654321', 'Bearer abc', 'sid=1']) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain('[REDACTED]');
  });

  it('scrubs phone numbers and emails out of provider error text', () => {
    const out = scrubPii('919400911002 is not a valid WhatsApp user, mail person@example.com, +91 98765 43210');
    expect(out).not.toMatch(/9400911002|person@example\.com|98765 43210/);
  });
});
