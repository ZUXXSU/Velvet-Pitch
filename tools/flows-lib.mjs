import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export const API = process.env.API ?? 'http://localhost:8090';
export const PAY = process.env.PAY ?? 'http://localhost:4010';
export const PAYADMIN = process.env.PAYADMIN ?? 'http://localhost:4011';
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@velvetpitch.com';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'AdminPass#2026x';
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'DemoPass#2026x';
export const ADMIN_TOTP = process.env.SEED_ADMIN_TOTP_SECRET ?? '';

export const results = [];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function check(name, ok, note = '') {
  results.push({ name, ok: Boolean(ok), note: ok ? '' : String(note).slice(0, 300) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  :: ${String(note).slice(0, 300)}`}`);
  return Boolean(ok);
}

export async function http(method, url, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

export const api = (method, path, opts) => http(method, API + path, opts);

function b32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

export function totp(secret, at = Date.now()) {
  const t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', b32(secret)).update(t).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

const STATE_FILE = process.env.FLOWS_STATE ?? '/tmp/velvet-flows-state.json';
const secrets = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
if (ADMIN_TOTP) secrets[ADMIN_EMAIL] = ADMIN_TOTP;
const sessions = new Map();

export async function staffLogin(email = ADMIN_EMAIL, password = email === ADMIN_EMAIL ? ADMIN_PASSWORD : DEMO_PASSWORD) {
  if (sessions.has(email)) return sessions.get(email);
  const l = await api('POST', '/v1/auth/login', { body: { email, password } });
  if (!l.json?.mfaToken) throw new Error(`staff login ${email}: ${l.status} ${l.text.slice(0, 200)}`);
  let code;
  let v;
  if (l.json.enrollmentRequired || !secrets[email]) {
    const enr = await api('POST', '/v1/auth/mfa/totp/enroll', { body: { mfaToken: l.json.mfaToken } });
    if (!enr.json?.secret) throw new Error(`staff enroll ${email}: ${enr.text.slice(0, 200)}`);
    code = totp(enr.json.secret);
    v = await api('POST', '/v1/auth/mfa/totp/enroll/verify', { body: { mfaToken: l.json.mfaToken, code } });
    secrets[email] = enr.json.secret;
    writeFileSync(STATE_FILE, JSON.stringify(secrets));
  } else {
    code = totp(secrets[email]);
    v = await api('POST', '/v1/auth/mfa/verify', { body: { mfaToken: l.json.mfaToken, code } });
    if (!v.json?.accessToken && /already used/.test(v.text)) {
      await sleep(30_000 - (Date.now() % 30_000) + 500);
      code = totp(secrets[email]);
      v = await api('POST', '/v1/auth/mfa/verify', { body: { mfaToken: l.json.mfaToken, code } });
    }
  }
  if (!v.json?.accessToken) throw new Error(`staff mfa ${email}: ${v.text.slice(0, 200)}`);
  const sess = { email, token: v.json.accessToken, usedCode: code };
  sessions.set(email, sess);
  return sess;
}

export const adminLogin = () => staffLogin(ADMIN_EMAIL);

export async function stepUp(email = ADMIN_EMAIL) {
  const s = await staffLogin(email);
  if (s.steppedAt && Date.now() - s.steppedAt < 240_000) return s.token;
  let code = totp(secrets[email]);
  if (code === s.usedCode) {
    await sleep(30_000 - (Date.now() % 30_000) + 500);
    code = totp(secrets[email]);
  }
  const r = await api('POST', '/v1/auth/step-up', { token: s.token, body: { code } });
  if (r.status >= 300) throw new Error(`step-up ${email}: ${r.text.slice(0, 200)}`);
  s.usedCode = code;
  s.steppedAt = Date.now();
  return s.token;
}

export const adminStepUp = () => stepUp(ADMIN_EMAIL);

export async function brandLogin(email) {
  const l = await api('POST', '/v1/auth/login', { body: { email, password: DEMO_PASSWORD } });
  if (!l.json?.accessToken) throw new Error(`brand login ${email}: ${l.text.slice(0, 200)}`);
  return l.json.accessToken;
}

export function summary() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\nTOTAL ${results.length} PASS ${results.length - failed.length} FAIL ${failed.length}`);
  return failed.length;
}

export const SOCIAL = process.env.SOCIAL ?? 'http://localhost:4600';
export const MAIL = process.env.EMU ?? 'http://127.0.0.1:4566';
export const MSG = process.env.MSG ?? 'http://localhost:4700';

export function resetRateLimits() {
  const redis = (...a) => execFileSync('redis-cli', a, { encoding: 'utf8' });
  const keys = ['ip', 'gap', '10m', '1d'].flatMap((k) => redis('--scan', '--pattern', `velvet:otp:${k}:*`).split('\n').filter(Boolean));
  const throttle = redis('--scan', '--pattern', '*:default}:*').split('\n').filter(Boolean);
  for (const k of [...keys, ...throttle]) redis('del', k);
}

export async function creatorLoginEmail(email) {
  resetRateLimits();
  await http('DELETE', `${MAIL}/__mail`);
  const sent = await api('POST', '/v1/auth/otp/send', { body: { channel: 'email', identifier: email, purpose: 'login' } });
  if (sent.status === 429) {
    const wait = (sent.json?.error?.details?.retryAfterSec ?? 30) + 1;
    await sleep(wait * 1000);
    return creatorLoginEmail(email);
  }
  if (sent.status >= 300) throw new Error(`otp send ${email}: ${sent.text.slice(0, 200)}`);
  let code = null;
  for (let i = 0; i < 20 && !code; i++) {
    await sleep(700);
    const mails = (await http('GET', `${MAIL}/__mail`)).json ?? [];
    code = mails.map((m) => /\b(\d{6})\b/.exec(String(m.raw).replace(/=\r?\n/g, ''))?.[1]).filter(Boolean).pop() ?? null;
  }
  if (!code) throw new Error(`no otp mail for ${email}`);
  const v = await api('POST', '/v1/auth/otp/verify', { body: { otpId: sent.json.otpId, code } });
  if (!v.json?.accessToken) throw new Error(`otp verify ${email}: ${v.text.slice(0, 200)}`);
  return v.json.accessToken;
}

export async function oauthConsent(authUrl, personaId, { decision = 'allow' } = {}) {
  const url = new URL(authUrl);
  const page = await fetch(authUrl, { redirect: 'manual' });
  const form = new URLSearchParams(url.searchParams);
  form.set('persona', personaId);
  form.set('decision', decision);
  const html = await page.text();
  for (const m of html.matchAll(/name="granted"[^>]*value="([^"]+)"/g)) form.append('granted', m[1]);
  const action = url.hostname === 'www.instagram.com' || url.port === '4601' ? `${url.origin}/oauth/authorize/consent` : `${url.origin}/signin/oauth/consent`;
  const post = await fetch(action, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form.toString() });
  const loc = post.headers.get('location');
  return { pageStatus: page.status, status: post.status, location: loc, text: loc ? '' : await post.text() };
}

export async function followCallback(location) {
  const u = new URL(location);
  const r = await fetch(API + u.pathname + u.search, { redirect: 'manual' });
  return { status: r.status, location: r.headers.get('location') };
}
