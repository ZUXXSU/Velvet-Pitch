import { SHOTS, sql, text, launch, flow, go, assert, adminLogin, overflow, stepUp, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);
await adminLogin(page);

await flow('payouts list tabs + create batch', page, async () => {
  await go(page, '/admin/payouts/');
  await page.waitForTimeout(1500);
  for (const t of ['On hold', 'Processing', 'Paid', 'Failed', 'Reversed', 'Queued']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(500);
  }
  const boxes = page.locator('main tbody input[type=checkbox], main [role=checkbox]');
  const n = await boxes.count();
  assert(n >= 2, 'no selectable payouts: ' + n);
  await boxes.nth(0).click();
  await boxes.nth(1).click();
  await page.getByRole('button', { name: /Create batch/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create batch' }).click();
  await stepUp(page);
  await page.waitForTimeout(1800);
  await overflow(page, '/admin/payouts', mobile);
});

await flow('payout batch release with step-up', page, async () => {
  await go(page, '/admin/payouts/batches/');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Release' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /Verify & release/ }).click();
  await stepUp(page);
  await page.waitForTimeout(2500);
  await overflow(page, '/admin/payouts/batches', mobile);
});

await flow('discrepancy create + resolve', page, async () => {
  const appId = sql("select a.id from applications a where a.status in ('live','completed') and not exists (select 1 from discrepancies d where d.application_id=a.id) limit 1");
  assert(appId, 'no application for discrepancy');
  await go(page, '/admin/payouts/discrepancies/');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'New discrepancy' }).click();
  const d = page.getByRole('dialog');
  await d.locator('input').first().fill(appId);
  await d.locator('textarea').fill('E2E discrepancy ' + stamp);
  await d.getByRole('button', { name: 'Raise discrepancy' }).click();
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Resolve' }).first().click();
  const r = page.getByRole('dialog');
  const ins = r.locator('input');
  await ins.nth(0).fill('6000');
  await ins.nth(1).fill('5000');
  await r.getByRole('button', { name: 'Resolve', exact: true }).click();
  await page.waitForTimeout(2000);
  await overflow(page, '/admin/payouts/discrepancies', mobile);
});

await flow('fee rules editor save', page, async () => {
  await go(page, '/admin/fee-rules/');
  await page.waitForTimeout(2000);
  const inp = page.locator('main input:not([type=checkbox])').first();
  const v = await inp.inputValue();
  await inp.fill(v === '13' ? '12' : '13');
  await page.getByRole('button', { name: 'Save' }).click();
  await stepUp(page);
  await page.waitForTimeout(1800);
  await overflow(page, '/admin/fee-rules', mobile);
});

await flow('integrations toggle save with step-up', page, async () => {
  await go(page, '/admin/integrations/');
  await page.waitForTimeout(2500);
  const sel = page.locator('main select').first();
  const cur = await sel.inputValue();
  const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  await sel.selectOption(opts.find((x) => x !== cur));
  await page.getByRole('button', { name: 'Save' }).first().click();
  await stepUp(page);
  await page.waitForTimeout(1800);
  await overflow(page, '/admin/integrations', mobile);
});

await flow('roles create role', page, async () => {
  await go(page, '/admin/roles/');
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'New role' }).click();
  const d = page.getByRole('dialog');
  await d.locator('input').first().fill('E2E Role ' + stamp);
  await d.getByRole('button', { name: 'Create role' }).click();
  await stepUp(page);
  await page.waitForTimeout(2000);
  assert(new RegExp('E2E Role ' + stamp).test(await text(page)), 'role not listed');
  await overflow(page, '/admin/roles', mobile);
});

await flow('staff invite', page, async () => {
  await go(page, '/admin/staff/');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Invite' }).first().click();
  const d = page.getByRole('dialog');
  await d.locator('input[type=email]').fill(`e2e${stamp}@velvetpitch.com`);
  await d.locator('input').nth(1).fill('E2E Staff');
  await d.getByText('Finance', { exact: true }).click();
  await d.getByRole('button', { name: /Send invite/ }).click();
  await stepUp(page);
  await page.waitForTimeout(2000);
  await page.fill('input[aria-label="Search staff"]', 'e2e' + stamp);
  await page.waitForTimeout(1500);
  assert(new RegExp('e2e' + stamp).test(await text(page)), 'staff not listed');
  await overflow(page, '/admin/staff', mobile);
});

await flow('moderation resolve', page, async () => {
  await go(page, '/admin/moderation/');
  await page.waitForTimeout(1500);
  const before = await page.getByRole('button', { name: 'Allow', exact: true }).count();
  assert(before > 0, 'nothing to moderate');
  await page.getByRole('button', { name: 'Allow', exact: true }).first().click();
  await page.waitForTimeout(1800);
  await page.getByText('Allowed', { exact: true }).first().waitFor({ timeout: 5000 });
  await page.getByRole('tab', { name: 'Allowed' }).click();
  await overflow(page, '/admin/moderation', mobile);
});

await flow('audit log + verify chain', page, async () => {
  await go(page, '/admin/audit/');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Verify chain' }).click();
  await page.waitForTimeout(3000);
  const t = await text(page);
  assert(/intact|valid|verified|ok/i.test(t), 'no verify result');
  await overflow(page, '/admin/audit', mobile);
});

await flow('DSR queue renders', page, async () => {
  await go(page, '/admin/privacy/dsr/');
  await page.waitForTimeout(2500);
  assert(!/couldn.t load/.test(await text(page)), 'page crashed');
  assert(/data principal/i.test(await text(page)), 'no table');
  await overflow(page, '/admin/privacy/dsr', mobile);
});

await flow('incidents log', page, async () => {
  await go(page, '/admin/privacy/incidents/');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Log incident' }).click();
  const d = page.getByRole('dialog');
  await d.locator('input').first().fill('E2E incident ' + stamp);
  const ta = d.locator('textarea');
  if (await ta.count()) await ta.first().fill('E2E incident details');
  await d.getByRole('button', { name: /Log|Save|Create/ }).last().click();
  await page.waitForTimeout(2000);
  await overflow(page, '/admin/privacy/incidents', mobile);
});

await flow('admin settings', page, async () => {
  await go(page, '/admin/settings/');
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: 'Dark' }).click();
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1000);
  assert(await page.evaluate(() => document.documentElement.classList.contains('dark') || document.documentElement.dataset.theme === 'dark'), 'dark not persisted');
  await page.getByRole('tab', { name: 'Light' }).click();
  await overflow(page, '/admin/settings', mobile);
});

await flow('admin logout', page, async () => {
  await go(page, '/admin/settings/');
  await page.getByRole('button', { name: 'Sign out' }).click();
  const c = page.getByRole('dialog').getByRole('button', { name: /Sign out/ });
  if (await c.count()) await c.click();
  await page.waitForURL(/admin\/login/, { timeout: 15000 });
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
