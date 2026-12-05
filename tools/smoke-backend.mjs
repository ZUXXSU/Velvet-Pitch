import { createHmac } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const B = process.env.API ?? 'http://localhost:8090';
const EMU = process.env.EMU ?? 'http://127.0.0.1:4566';
const STATE = process.env.SMOKE_STATE ?? '/tmp/velvet-smoke-state.json';
const CONTACTS = process.env.SMOKE_CONTACTS;
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
if (process.env.SEED_ADMIN_TOTP_SECRET) state.adminTotp = process.env.SEED_ADMIN_TOTP_SECRET;
const contacts = CONTACTS && existsSync(CONTACTS) ? JSON.parse(readFileSync(CONTACTS, 'utf8')) : [];
if (!contacts.length && process.env.CREATOR_EMAIL) contacts.push({ id: process.env.CREATOR_ID ?? '88041e2d-7d28-57a2-a558-da12f74faec2', email: process.env.CREATOR_EMAIL });
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@velvetpitch.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'AdminPass#2026x';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'DemoPass#2026x';
const BRAND_EMAIL = process.env.BRAND_EMAIL ?? 'harini.fernandes@littlesprout.test';
const CREATOR_ID = process.env.CREATOR_ID ?? '88041e2d-7d28-57a2-a558-da12f74faec2';

const results = [];
const brandBodies = [];

async function call(name, method, path, { token, body, expect = [200, 201, 204], headers = {} } = {}) {
  const res = await fetch(B + path, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  const ok = (Array.isArray(expect) ? expect : [expect]).includes(res.status);
  results.push({ name, method, path, status: res.status, ok, note: ok ? '' : text.slice(0, 220) });
  if (path.startsWith('/v1/brand/')) brandBodies.push(text);
  return { status: res.status, json, text };
}

function b32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

function totp(secret) {
  const t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac('sha1', b32(secret)).update(t).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function creatorToken() {
  const c = contacts.find((x) => x.id === CREATOR_ID);
  if (!c) return null;
  await fetch(`${EMU}/__mail`, { method: 'DELETE' });
  const sent = await call('creator otp send', 'POST', '/v1/auth/otp/send', { body: { channel: 'email', identifier: c.email, purpose: 'login' } });
  if (sent.status >= 300) return null;
  await sleep(1500);
  const mails = await (await fetch(`${EMU}/__mail`)).json();
  const code = mails.map((m) => /\b(\d{6})\b/.exec(m.raw.replace(/=\r?\n/g, ''))?.[1]).filter(Boolean).pop();
  results.push({ name: 'otp mail captured', method: '-', path: 'smtp sink', status: code ? 200 : 0, ok: Boolean(code), note: code ? '' : `mails=${mails.length}` });
  if (!code) return null;
  const v = await call('creator otp verify', 'POST', '/v1/auth/otp/verify', { body: { otpId: sent.json.otpId, code } });
  return v.json?.accessToken ?? null;
}

async function adminToken() {
  const al = await call('admin login', 'POST', '/v1/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (al.json?.accessToken) return al.json.accessToken;
  if (!al.json?.mfaToken) return null;
  if (state.adminTotp) {
    const ver = await call('admin mfa verify', 'POST', '/v1/auth/mfa/verify', { body: { mfaToken: al.json.mfaToken, code: totp(state.adminTotp) } });
    return ver.json?.accessToken ?? null;
  }
  const enr = await call('admin totp enroll', 'POST', '/v1/auth/mfa/totp/enroll', { body: { mfaToken: al.json.mfaToken } });
  if (!enr.json?.secret) return null;
  const ver = await call('admin totp enroll verify', 'POST', '/v1/auth/mfa/totp/enroll/verify', { body: { mfaToken: al.json.mfaToken, code: totp(enr.json.secret) } });
  state.adminTotp = enr.json.secret;
  writeFileSync(STATE, JSON.stringify(state));
  return ver.json?.accessToken ?? null;
}

await call('health', 'GET', '/health');
await call('lookups', 'GET', '/v1/meta/lookups');
await call('jwks', 'GET', '/.well-known/jwks.json');
await call('me unauth', 'GET', '/v1/me', { expect: 401 });

const ctoken = await creatorToken();
const ct = (n, m, p, o = {}) => call(`creator ${n}`, m, p, { token: ctoken, ...o });
if (ctoken) {
  for (const [n, p] of [['me', '/v1/me'], ['profile', '/v1/creator/profile'], ['settings', '/v1/creator/settings'], ['dashboard', '/v1/creator/dashboard'], ['credits', '/v1/creator/credits'], ['portfolio', '/v1/creator/portfolio'], ['socials', '/v1/creator/socials'], ['hashtags', '/v1/creator/hashtags'], ['kyc', '/v1/creator/kyc'], ['payouts', '/v1/creator/payouts'], ['invoices', '/v1/creator/invoices'], ['applications', '/v1/creator/applications'], ['notifications', '/v1/notifications'], ['blocked-brands', '/v1/creator/blocked-brands'], ['portfolio-templates', '/v1/portfolio-templates']]) await ct(n, 'GET', p);
  await ct('notifications read-all', 'POST', '/v1/notifications/read-all', { body: {} });
  const list = await ct('campaigns list', 'GET', '/v1/campaigns?pageSize=50');
  const items = list.json?.data ?? [];
  if (items[0]) await ct('campaign detail', 'GET', `/v1/campaigns/${items[0].id}`);
  const target = items.find((c) => !c.hasApplied);
  if (target) await ct('campaign apply', 'POST', `/v1/campaigns/${target.id}/apply`, { body: { note: 'smoke' }, expect: [201, 402, 409, 422] });
  await ct('uploads presign', 'POST', '/v1/uploads/presign', { body: { purpose: 'avatar', contentType: 'image/png', sizeBytes: 1000 } });
  await ct('brand route forbidden', 'GET', '/v1/brand/campaigns', { expect: 403 });
  await ct('admin route forbidden', 'GET', '/v1/admin/overview', { expect: 403 });
}

const login = await call('brand login', 'POST', '/v1/auth/login', { body: { email: BRAND_EMAIL, password: DEMO_PASSWORD } });
const btoken = login.json?.accessToken;
const bt = (n, m, p, o = {}) => call(`brand ${n}`, m, p, { token: btoken, ...o });
if (btoken) {
  for (const [n, p] of [['me', '/v1/me'], ['profile', '/v1/brand/profile'], ['settings', '/v1/brand/settings'], ['team', '/v1/brand/team'], ['blocked-creators', '/v1/brand/blocked-creators'], ['billing summary', '/v1/brand/billing/summary'], ['invoices', '/v1/brand/invoices'], ['campaign-requests', '/v1/brand/campaign-requests'], ['notifications', '/v1/notifications']]) await bt(n, 'GET', p);
  const cl = await bt('campaigns list', 'GET', '/v1/brand/campaigns?pageSize=50');
  const camp = (cl.json?.data ?? []).find((c) => c.status === 'live') ?? cl.json?.data?.[0];
  await bt('campaign detail', 'GET', `/v1/brand/campaigns/${camp.id}`);
  await bt('campaign delegation', 'GET', `/v1/brand/campaigns/${camp.id}/delegation`);
  await bt('campaign posts', 'GET', `/v1/brand/campaigns/${camp.id}/posts`);
  const created = await bt('campaign create', 'POST', '/v1/brand/campaigns', {
    body: { title: 'Smoke Campaign', type: 'paid', contentType: 'reel', budgetPaise: 5000000, deliverables: ['1 reel'], slots: 3, deadline: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10), guidelines: 'Be real.', criteria: { tiers: ['micro'], languages: [], locations: [] } },
    expect: 201,
  });
  if (created.json?.id) {
    await bt('campaign patch', 'PATCH', `/v1/brand/campaigns/${created.json.id}`, { body: { title: 'Smoke Campaign v2' } });
    await bt('campaign publish', 'POST', `/v1/brand/campaigns/${created.json.id}/publish`, { body: {}, expect: [200, 402, 409, 422] });
  }
  const al = await bt('applications list', 'GET', '/v1/brand/applications?pageSize=50');
  const appl = (al.json?.data ?? []).find((a) => a.status === 'applied') ?? al.json?.data?.[0];
  if (appl) {
    await bt('application detail', 'GET', `/v1/brand/applications/${appl.id}`);
    await bt('application shortlist', 'POST', `/v1/brand/applications/${appl.id}/shortlist`, { body: {}, expect: [200, 409, 422] });
    await bt('application approve', 'POST', `/v1/brand/applications/${appl.id}/approve`, { body: {}, expect: [200, 409, 422] });
  }
  await bt('export job', 'POST', '/v1/exports', { body: { scope: 'brand_applicants', format: 'csv' }, expect: [200, 201, 202] });
  await bt('admin forbidden', 'GET', '/v1/admin/overview', { expect: 403 });
}

const noSession = await call('admin login has no session before second factor', 'POST', '/v1/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
results.push({ name: 'admin login returns mfaRequired and no accessToken', method: '-', path: '/v1/auth/login', status: noSession.status, ok: noSession.json?.mfaRequired === true && !noSession.json?.accessToken && !noSession.json?.refreshToken, note: '' });
if (noSession.json?.mfaToken) {
  await call('admin mfa token is not an access token', 'GET', '/v1/me', { token: noSession.json.mfaToken, expect: 401 });
  await call('admin mfa wrong code rejected', 'POST', '/v1/auth/mfa/verify', { body: { mfaToken: noSession.json.mfaToken, code: '000000' }, expect: [400, 401] });
}
const atoken = await adminToken();
const at = (n, m, p, o = {}) => call(`admin ${n}`, m, p, { token: atoken, ...o });
if (atoken) {
  await at('me', 'GET', '/v1/me');
  await at('overview', 'GET', '/v1/admin/overview');
  await at('creators search', 'GET', '/v1/admin/creators?q=a&tier=micro&tier=macro&minTrust=40&minEngagement=1&sort=-followers&pageSize=10');
  const cr = await at('creators list', 'GET', '/v1/admin/creators?pageSize=5');
  const cid = cr.json?.data?.[0]?.id;
  await at('creator detail', 'GET', `/v1/admin/creators/${cid}`);
  await at('creator trust', 'GET', `/v1/admin/creators/${cid}/trust`);
  for (const [n, p] of [['permissions', '/v1/admin/permissions'], ['roles list', '/v1/admin/roles'], ['staff list', '/v1/admin/staff'], ['audit list', '/v1/admin/audit?pageSize=10'], ['audit verify', '/v1/admin/audit/verify'], ['brands', '/v1/admin/brands'], ['campaigns', '/v1/admin/campaigns'], ['kyc', '/v1/admin/kyc'], ['payouts', '/v1/admin/payouts'], ['invoices', '/v1/admin/invoices']]) await at(n, 'GET', p);
  await at('export job', 'POST', '/v1/exports', { body: { scope: 'admin_creators', format: 'csv', reasonCode: 'ops' }, expect: [200, 201, 202, 400, 403, 422] });
}
await call('docs openapi', 'GET', '/docs/openapi.json');

const flat = brandBodies.join('\n');
const leaks = [];
for (const c of contacts) {
  if (flat.toLowerCase().includes(c.email.toLowerCase())) leaks.push(['email', c.id]);
  for (const p of [c.phone, c.whatsapp]) if (p && flat.includes(p.slice(-10))) leaks.push(['phone', c.id]);
}
let pass = 0;
for (const r of results) {
  if (r.ok) pass++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${String(r.status).padEnd(4)} ${r.method.padEnd(6)} ${r.name.padEnd(28)} ${r.path}${r.note ? `  :: ${r.note}` : ''}`);
}
console.log(`\nTOTAL ${results.length} PASS ${pass} FAIL ${results.length - pass}`);
console.log(`brand responses scanned: ${brandBodies.length}, bytes ${flat.length}, creator contact leaks: ${leaks.length}`);
