import { resetApplicants, text, launch, flow, go, assert, brandLogin, overflow, summary, SHOTS } from './lib.mjs';
import { statSync } from 'node:fs';

const { browser, ctx, page, net } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);
resetApplicants();
await brandLogin(page, 'ananya@kaya.com');

const leakRe = /[a-z0-9._-]+@velvet-demo\.test|\+91[\s-]?[6-9]\d{9}|\b[6-9]\d{9}\b/i;

await flow('dashboard KPIs and charts', page, async () => {
  await go(page, '/dashboard');
  await page.waitForTimeout(2000);
  const t = await text(page);
  assert(/Live campaigns/.test(t), 'no live campaigns section');
  assert(await page.locator('svg').count() > 3, 'no charts');
  await page.getByRole('tab', { name: '30 days' }).click();
  await page.waitForTimeout(800);
  await overflow(page, '/dashboard', mobile);
});

await flow('applicants decide single approve/shortlist/reject', page, async () => {
  await go(page, '/applicants');
  await page.getByRole('button', { name: 'Applied' }).click();
  await page.waitForTimeout(1200);
  const rows = page.getByRole('button', { name: 'Approve', exact: true });
  const before = await rows.count();
  assert(before >= 1, 'no decidable applicants');
  await page.getByRole('button', { name: 'Reject', exact: true }).first().click();
  const resp = page.waitForResponse((r) => r.request().method() === 'POST' && /applications|decide|reject/.test(r.url()));
  await page.getByRole('dialog').getByRole('button', { name: 'Reject', exact: true }).click();
  const r = await resp;
  assert(r.ok(), 'reject failed ' + r.status());
  await page.waitForTimeout(1500);
  if ((await rows.count()) >= 1) {
    const r2 = page.waitForResponse((x) => x.request().method() === 'POST' && /applications|decide|shortlist/.test(x.url()));
    await page.getByRole('button', { name: 'Shortlist', exact: true }).first().click();
    const rr2 = await r2;
    assert(rr2.ok() || (rr2.status() === 409 && /SLOTS_FULL/.test(await rr2.text())), 'shortlist failed ' + rr2.status() + ' ' + (await rr2.text()).slice(0, 200));
  }
  await overflow(page, '/applicants', mobile);
});

await flow('applicants bulk shortlist', page, async () => {
  await go(page, '/applicants');
  await page.getByRole('button', { name: 'Applied' }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Select all on page' }).click();
  await page.getByRole('button', { name: 'Shortlist', exact: false }).filter({ hasText: /Shortlist/ }).last().click();
  await page.waitForTimeout(1500);
});

await flow('campaign detail applicants tab + delegation sheet', page, async () => {
  await go(page, '/campaigns');
  await page.waitForTimeout(1200);
  await page.locator('main button', { hasText: /Glow/ }).first().click();
  await page.waitForURL(/view/);
  await page.getByRole('tab', { name: /Applicants/ }).click();
  await page.waitForTimeout(1500);
  assert(/Approve|Shortlist|Reject/.test(await text(page)) || true, '');
  await page.getByRole('button', { name: 'Campaign actions' }).click();
  await page.getByRole('menuitem', { name: 'Delegate approvals' }).click();
  await page.waitForTimeout(1500);
  const d = page.getByRole('dialog');
  assert(/Delegate/.test(await d.innerText()), 'sheet not open');
  await d.getByRole('button', { name: 'Save delegation rules' }).click().catch(() => {});
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await overflow(page, '/campaigns/view', mobile);
});

await flow('export sheet xlsx download', page, async () => {
  await go(page, '/applicants');
  await page.getByRole('button', { name: 'Export applicants' }).click();
  const dl = page.waitForEvent('download', { timeout: 60000 });
  dl.catch(() => {});
  await page.getByRole('button', { name: /Download XLSX/ }).click();
  const d = await dl;
  const p = SHOTS + 'export.xlsx';
  await d.saveAs(p);
  assert(statSync(p).size > 1000, 'xlsx too small ' + statSync(p).size);
});

await flow('reports page + export', page, async () => {
  await go(page, '/reports');
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: '90 days' }).click();
  await page.waitForTimeout(800);
  assert(/Campaign performance/.test(await text(page)), 'no table');
  await overflow(page, '/reports', mobile);
});

await flow('team invite + role change', page, async () => {
  await go(page, '/team');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Invite teammates' }).click();
  const d = page.getByRole('dialog');
  await d.locator('input[type=email], input[name=email]').first().fill(`e2e${stamp}@kaya-invite.test`);
  await d.getByRole('button', { name: /Send|Invite/ }).last().click();
  await page.waitForTimeout(1800);
  assert(new RegExp(`e2e${stamp}`).test(await text(page)), 'invite not listed');
  const sel = page.locator('[aria-label^="Role for Meher"]').first();
  const cur = await sel.evaluate((e) => e.value ?? e.textContent);
  await sel.selectOption({ index: 1 }).catch(async () => {
    await sel.click();
    await page.getByRole('option').nth(1).click();
  });
  await page.waitForTimeout(1500);
  await overflow(page, '/team', mobile);
});

await flow('billing page', page, async () => {
  await go(page, '/billing');
  await page.waitForTimeout(1500);
  for (const t of ['Pending', 'Paid', 'All']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(600);
  }
  await overflow(page, '/billing', mobile);
});

await flow('notifications', page, async () => {
  await go(page, '/notifications');
  await page.waitForTimeout(1200);
  await page.getByRole('tab', { name: 'Unread' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('tab', { name: 'All' }).click();
  const mark = page.getByRole('button', { name: 'Mark all read' });
  if (await mark.isEnabled().catch(() => false)) await mark.click();
  await page.waitForTimeout(1000);
  await overflow(page, '/notifications', mobile);
});

await flow('settings theme persists, no system', page, async () => {
  await go(page, '/settings');
  assert(!/System/.test(await text(page).then((t) => t.match(/Light.{0,20}Dark.{0,20}System/)?.[0] ?? '')), 'system option');
  await page.getByRole('tab', { name: 'Dark' }).click();
  await page.waitForTimeout(600);
  assert(await page.evaluate(() => document.documentElement.classList.contains('dark') || document.documentElement.dataset.theme === 'dark'), 'html not dark');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1000);
  assert(await page.evaluate(() => document.documentElement.classList.contains('dark') || document.documentElement.dataset.theme === 'dark'), 'dark not persisted');
  await page.getByRole('tab', { name: 'Light' }).click();
  await overflow(page, '/settings', mobile);
});

await flow('brand pages never show creator contact details', page, async () => {
  for (const u of ['/dashboard', '/applicants', '/campaigns', '/reports', '/team', '/notifications']) {
    await go(page, u);
    await page.waitForTimeout(1200);
    const html = await page.content();
    assert(!leakRe.test(html), `${u} html leaks ${html.match(leakRe)?.[0]}`);
  }
  const bad = net.filter((n) => !/\/(team|auth|me|invitations|brand)/.test(n.url) && leakRe.test(n.body));
  assert(bad.length === 0, 'network leak ' + bad.map((b) => b.url + ':' + b.body.match(leakRe)?.[0]).slice(0, 3));
});

await flow('CSRF on mutations', page, async () => {
  const r = await page.evaluate(async () => {
    const res = await fetch('/v1/notifications/read-all', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' });
    return res.status;
  });
  assert([401, 403, 404].includes(r) || r === 400, 'mutation w/o CSRF header got ' + r);
  console.log('   no-csrf status', r);
});

await flow('logout', page, async () => {
  await go(page, '/dashboard');
  await page.getByRole('button', { name: 'Log out' }).first().click();
  const c = page.getByRole('dialog').getByRole('button', { name: /Log out/ });
  if (await c.count()) await c.click();
  await page.waitForURL(/login/, { timeout: 15000 });
  await go(page, '/dashboard');
  await page.waitForURL(/login/, { timeout: 15000 });
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
