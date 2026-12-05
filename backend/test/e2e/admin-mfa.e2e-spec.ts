import { randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { hashPassword } from '../../src/modules/core/auth/password.util.js';
import { startHarness, type Harness } from './harness.js';

describe('admin sign-in always requires a second factor', () => {
  let h: Harness;
  const email = `mfa-admin-${randomUUID().slice(0, 8)}@velvet-staff.test`;
  const password = 'Str0ng#Passw0rd-x1';
  let mfaToken = '';
  let secret = '';

  const post = (url: string, payload: object, headers: Record<string, string> = {}) =>
    h.inject({ method: 'POST', url, headers: { 'content-type': 'application/json', ...headers }, payload });

  beforeAll(async () => {
    h = await startHarness();
    const prisma = h.get(PrismaService);
    const crypto = h.get(CryptoService);
    const user = await prisma.user.create({
      data: { kind: 'admin', status: 'active', name: 'MFA Admin', email, emailHash: crypto.blindIndexEmail(email), passwordHash: await hashPassword(password), mfaEnabled: false },
    });
    await prisma.staffProfile.create({ data: { userId: user.id, title: 'Tester', department: 'QA', mfaRequired: true } });
  });

  afterAll(async () => {
    await h?.stop();
  });

  it('admin without an enrolled factor gets enrollmentRequired and no session', async () => {
    const res = await post('/v1/auth/login', { email, password });
    expect(res.statusCode).toBeLessThan(300);
    const body = res.json();
    expect(body.accessToken).toBeUndefined();
    expect(body.refreshToken).toBeUndefined();
    expect(body.mfaRequired).toBe(true);
    expect(body.enrollmentRequired).toBe(true);
    expect(body.methods).toEqual([]);
    mfaToken = body.mfaToken;
    expect(mfaToken.length).toBeGreaterThan(20);
  });

  it('the enrollment token is not an access token', async () => {
    for (const url of ['/v1/me', '/v1/admin/overview', '/v1/notifications']) {
      const res = await h.inject({ method: 'GET', url, headers: { authorization: `Bearer ${mfaToken}` } });
      expect(res.statusCode).toBe(401);
    }
  });

  it('a code cannot be verified before a factor exists', async () => {
    const res = await post('/v1/auth/mfa/verify', { mfaToken, code: '123456' });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.json().accessToken).toBeUndefined();
  });

  it('enrollment with a wrong code is refused, the right code opens a session', async () => {
    const enr = await post('/v1/auth/mfa/totp/enroll', { mfaToken });
    expect(enr.statusCode).toBeLessThan(300);
    secret = enr.json().secret;
    const bad = await post('/v1/auth/mfa/totp/enroll/verify', { mfaToken, code: '000000' });
    expect(bad.statusCode).toBeGreaterThanOrEqual(400);
    const ok = await post('/v1/auth/mfa/totp/enroll/verify', { mfaToken, code: authenticator.generate(secret) });
    expect(ok.statusCode).toBeLessThan(300);
    expect(ok.json().accessToken).toBeTruthy();
  });

  it('after enrollment every login asks for the code and enrollment is closed', async () => {
    const res = await post('/v1/auth/login', { email, password });
    const body = res.json();
    expect(body.accessToken).toBeUndefined();
    expect(body.methods).toContain('totp');
    expect(body.enrollmentRequired).toBeUndefined();
    const again = await post('/v1/auth/mfa/totp/enroll', { mfaToken: body.mfaToken });
    expect(again.statusCode).toBe(403);
    const wrong = await post('/v1/auth/mfa/verify', { mfaToken: body.mfaToken, code: '000000' });
    expect(wrong.statusCode).toBe(401);
    const right = await post('/v1/auth/mfa/verify', { mfaToken: body.mfaToken, code: authenticator.generate(secret) });
    expect(right.json().accessToken).toBeTruthy();
  });
});
