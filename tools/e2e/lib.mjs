import { chromium } from '../../backend/node_modules/playwright-core/index.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const env = {};
for (const l of readFileSync(new URL('../../.env', import.meta.url), 'utf8').split('\n')) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
export const ENV = { ...env, ...process.env };
export const BASE = process.env.BASE ?? 'http://localhost:8090';
export const SHOTS = fileURLToPath(new URL('../../.local/shots/e2e/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
export const DEMO = ENV.SEED_DEMO_PASSWORD;
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'staff.super_admin@velvet-demo.test';
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? ENV.SEED_DEMO_PASSWORD;
const ADMIN_SECRET_FILE = `${SHOTS}.e2e-admin-totp.json`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function authenticator() {
  const require = createRequire(new URL('../../backend/package.json', import.meta.url));
  return require('otplib').authenticator;
}

function storedSecret() {
  try {
    return JSON.parse(readFileSync(ADMIN_SECRET_FILE, 'utf8'))[ADMIN_EMAIL] ?? null;
  } catch {
    return null;
  }
}

export function totp() {
  const secret = storedSecret() ?? (ADMIN_EMAIL === ENV.SEED_ADMIN_EMAIL ? ENV.SEED_ADMIN_TOTP_SECRET : null);
  if (!secret) throw new Error('no TOTP secret for ' + ADMIN_EMAIL);
  return authenticator().generate(secret);
}

async function api(path, body) {
  const r = await fetch(BASE + '/v1' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null) };
}

export async function ensureAdminTotp() {
  if (ADMIN_EMAIL === ENV.SEED_ADMIN_EMAIL && ENV.SEED_ADMIN_TOTP_SECRET) return;
  const l = await api('/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (!l.json?.mfaToken) throw new Error(`e2e admin login ${ADMIN_EMAIL}: ${l.status} ${JSON.stringify(l.json).slice(0, 200)}`);
  if (!l.json.enrollmentRequired && storedSecret()) return;
  const enr = await api('/auth/mfa/totp/enroll', { mfaToken: l.json.mfaToken });
  if (!enr.json?.secret) throw new Error('e2e admin enroll: ' + JSON.stringify(enr.json).slice(0, 200));
  const v = await api('/auth/mfa/totp/enroll/verify', { mfaToken: l.json.mfaToken, code: authenticator().generate(enr.json.secret) });
  if (!v.json?.accessToken) throw new Error('e2e admin enroll verify: ' + JSON.stringify(v.json).slice(0, 200));
  let all = {};
  try {
    all = JSON.parse(readFileSync(ADMIN_SECRET_FILE, 'utf8'));
  } catch {}
  all[ADMIN_EMAIL] = enr.json.secret;
  writeFileSync(ADMIN_SECRET_FILE, JSON.stringify(all));
  writeFileSync(SHOTS + '.totp-step', String(Math.floor(Date.now() / 30000)));
}

export const results = [];
export async function flow(name, page, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name} (${Date.now() - t}ms)`);
  } catch (e) {
    const file = name.replace(/[^a-z0-9]+/gi, '_');
    try {
      await page.screenshot({ path: `${SHOTS}${file}.png`, fullPage: false });
    } catch {}
    results.push({ name, ok: false, note: String(e.message).split('\n')[0] });
    console.log(`FAIL  ${name} :: ${String(e.message).split('\n')[0]}  [${file}.png]`);
  }
}

export function assert(c, msg) {
  if (!c) throw new Error(msg);
}

export async function launch(opts = {}) {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  const net = [];
  page.on('response', async (r) => {
    const ct = r.headers()['content-type'] ?? '';
    if (r.url().includes('/v1/') && ct.includes('json')) {
      try {
        net.push({ url: r.url(), status: r.status(), method: r.request().method(), body: await r.text() });
      } catch {}
    }
  });
  page.setDefaultTimeout(15000);
  return { browser, ctx, page, net };
}

export async function go(page, path) {
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(800);
}

export async function overflow(page, label, mobile) {
  const old = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  await page.setViewportSize(old);
  mobile.push({ label, ...w, ok: w.sw <= w.cw + 1 });
}

export async function brandLogin(page, email, pw = DEMO) {
  await go(page, '/login');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', pw);
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 20000 });
}

export function summary() {
  const p = results.filter((r) => r.ok).length;
  console.log(`\nRESULT ${p} passed, ${results.length - p} failed`);
  return results.length - p;
}

export const text = (page) => page.evaluate(() => document.body.innerText ?? '');

export function sql(q) {
  const { execFileSync } = createRequire(import.meta.url)('node:child_process');
  return execFileSync('psql', ['-h', 'localhost', '-U', 'velvet', '-d', 'velvetpitch', '-At', '-c', q], { encoding: 'utf8' }).trim();
}

export function resetApplicants() {
  sql(`update applications set status='applied', decided_at=null, reason=null, updated_at=now() where id in (select a.id from applications a join campaigns c on c.id=a.campaign_id join brands b on b.id=c.brand_id where b.name='Kaya Cosmetics' and a.status in ('rejected','shortlisted') order by a.id limit 8)`);
}

export async function adminLogin(page) {
  await ensureAdminTotp();
  await go(page, '/admin/login');
  await page.fill('input[name=email]', ADMIN_EMAIL);
  await page.fill('input[name=password]', ADMIN_PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForTimeout(1500);
  const code = page.locator('input[name=code], input[autocomplete=one-time-code], input[inputmode=numeric]').first();
  await code.waitFor({ timeout: 15000 });
  await code.fill(await freshTotp());
  const btn = page.locator('button[type=submit]');
  if (await btn.count()) await btn.first().click().catch(() => {});
  await page.waitForURL(/admin\/?(overview|dashboard|$)|admin\/(?!login|mfa)/, { timeout: 20000 });
}

export async function freshTotp() {
  const stepFile = SHOTS + '.totp-step';
  const step = () => Math.floor(Date.now() / 30000);
  let last = -1;
  try {
    last = Number(readFileSync(stepFile, 'utf8'));
  } catch {}
  while (step() <= last) await sleep(1000);
  writeFileSync(stepFile, String(step()));
  return totp();
}

export async function stepUp(page, required = false) {
  const g = page.getByRole('group', { name: 'Authenticator code' });
  try {
    await g.waitFor({ timeout: required ? 10000 : 3500 });
  } catch {
    if (required) throw new Error('step-up prompt did not appear');
    return false;
  }
  const n = await g.locator('input').count();
  if (n < 6) throw new Error('OTP input renders ' + n + ' cells');
  await g.locator('input').first().click();
  await page.keyboard.type(await freshTotp(), { delay: 40 });
  await g.waitFor({ state: 'hidden', timeout: 15000 });
  return true;
}

export async function seedKycFile(creatorName) {
  const require = createRequire(new URL('../../backend/package.json', import.meta.url));
  const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
  const s3 = new S3Client({
    region: ENV.AWS_REGION ?? 'ap-south-1',
    endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:4567',
    forcePathStyle: true,
    credentials: { accessKeyId: ENV.AWS_ACCESS_KEY_ID ?? 'test', secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY ?? 'test' },
  });
  const Bucket = ENV.STORAGE_BUCKET_PRIVATE;
  const key = `e2e/kyc-${creatorName.replace(/\W+/g, '-')}.png`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: png, ContentType: 'image/png' }));
  sql(`update kyc_documents set file_key='${key}' where type='pan' and creator_id=(select id from creators where name='${creatorName}' limit 1)`);
}

export function resetApprovals() {
  sql(`update applications set status='under_review', decided_at=null, reason=null, updated_at=now() where id in (select a.id from applications a join delegation_rules d on d.campaign_id=a.campaign_id where d.delegate_to_velvet=true and a.status in ('rejected','shortlisted') order by a.id limit 8)`);
}
