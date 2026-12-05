import { BASE, text, launch, flow, go, assert, adminLogin, overflow, stepUp, summary, SHOTS } from './lib.mjs';
import { statSync } from 'node:fs';

const { browser, ctx, page, net } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);

await flow('admin 401 redirects to login', page, async () => {
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.goto('http://localhost:8090/admin/overview/', { waitUntil: 'load' });
  await p2.waitForURL(/admin\/login/, { timeout: 15000 });
  await c2.close();
});

await flow('admin login with TOTP + cookies', page, async () => {
  await adminLogin(page);
  const cookies = await ctx.cookies();
  const auth = cookies.filter((c) => /^(__Host-)?velvet_(at|rt)$/.test(c.name));
  assert(auth.length >= 1, 'no velvet auth cookie ' + cookies.map((c) => c.name));
  for (const c of auth) {
    assert(c.httpOnly, c.name + ' not HttpOnly');
    if (c.name.startsWith('__Host-')) assert(c.secure, c.name + ' flags');
    else assert(!BASE.startsWith('https:'), c.name + ' must use __Host- over https');
  }
});

await flow('admin overview', page, async () => {
  await go(page, '/admin/overview/');
  await page.waitForTimeout(1500);
  assert(/Work queues/.test(await text(page)), 'no queues');
  await overflow(page, '/admin/overview', mobile);
});

let creatorHref = null;
await flow('creators search + filters + export job', page, async () => {
  await go(page, '/admin/creators/');
  await page.waitForTimeout(1500);
  await page.fill('main input[placeholder*="Name, handle"]', 'neha');
  await page.waitForTimeout(1500);
  assert(/Neha/i.test(await text(page)), 'search no result');
  await page.fill('main input[placeholder*="Name, handle"]', '');
  await page.getByRole('button', { name: /Micro · 10K/ }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /Macro · 100K/ }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'More filters' }).click();
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Nano · 1K/ }).first().click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dl = page.waitForEvent('download', { timeout: 60000 });
  dl.catch(() => {});
  await page.getByRole('button', { name: /Export XLSX/ }).click();
  await stepUp(page);
  const d = await dl;
  await d.saveAs(SHOTS + 'admin-creators.xlsx');
  assert(statSync(SHOTS + 'admin-creators.xlsx').size > 1000, 'small xlsx');
  await overflow(page, '/admin/creators', mobile);
});

await flow('creator detail + trust override + reveal contact', page, async () => {
  await go(page, '/admin/creators/');
  await page.waitForTimeout(1500);
  await page.fill('main input[placeholder*="Name, handle"]', 'nehaglows');
  await page.waitForTimeout(1500);
  await page.locator('main table tbody tr, main [role=row]').filter({ hasText: /nehaglows/ }).first().click();
  await page.waitForURL(/creators\/view/);
  await page.waitForTimeout(2500);
  const pre = await text(page);
  assert(!/[a-z0-9]@velvet-demo\.test/.test(pre), 'contact visible before reveal');
  await page.getByRole('button', { name: 'Override' }).click();
  const d = page.getByRole('dialog');
  await d.locator('input[type=number]').fill('77');
  await d.locator('textarea').fill('E2E override verified by evidence ' + stamp);
  await d.getByRole('button', { name: /Override|Save|Confirm/ }).last().click();
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Reveal contact' }).click();
  await page.getByRole('dialog').locator('select').selectOption('payout_support');
  await page.getByRole('button', { name: 'Verify & reveal' }).click();
  await stepUp(page, true);
  await page.waitForTimeout(2000);
  assert(/[a-z0-9]@velvet-demo\.test/.test(await text(page)), 'contact not visible after reveal');
  await overflow(page, '/admin/creators/view', mobile);
});

await flow('csrf missing on admin mutation', page, async () => {
  const r = await page.evaluate(async () => (await fetch('/v1/admin/auth/logout', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' })).status);
  assert(r === 403 || r === 401 || r === 404, 'status ' + r);
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
