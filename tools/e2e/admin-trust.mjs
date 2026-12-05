import { launch, flow, go, assert, adminLogin, overflow, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
await adminLogin(page);

await flow('user reports queue renders with filters', page, async () => {
  const resp = page.waitForResponse((r) => /\/v1\/admin\/reports\?/.test(r.url()));
  await go(page, '/admin/trust/reports/');
  assert((await resp).ok(), 'reports api failed');
  await page.getByRole('tablist', { name: 'Report status' }).waitFor();
  await page.getByRole('group', { name: 'Target type' }).getByRole('button', { name: 'Page' }).click();
  await page.waitForTimeout(600);
  const resolve = page.getByRole('button', { name: 'Resolve' }).first();
  if (await resolve.count()) {
    await resolve.click();
    await page.getByRole('dialog').getByText('Resolve report').waitFor();
    await page.keyboard.press('Escape');
  }
  await overflow(page, '/admin/trust/reports', mobile);
});

await flow('enforcement console validates and lists actions', page, async () => {
  await go(page, '/admin/trust/enforcement/');
  await page.getByLabel(/Target ID/).fill('not-a-uuid');
  await page.getByLabel(/Reason/).fill('short');
  await page.getByRole('button', { name: /^Suspend/ }).last().click();
  await page.getByText('Paste the target ID (UUID)').waitFor();
  for (const tab of ['Applied', 'Cancelled', 'Needs 2nd admin']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(400);
  }
  await overflow(page, '/admin/trust/enforcement', mobile);
});

await flow('master pages list and create sheet', page, async () => {
  const resp = page.waitForResponse((r) => /\/v1\/admin\/pages\?/.test(r.url()));
  await go(page, '/admin/trust/pages/');
  assert((await resp).ok(), 'pages api failed');
  await page.getByRole('button', { name: 'New master page' }).click();
  await page.getByRole('dialog').getByText('New master page').waitFor();
  await page.keyboard.press('Escape');
  await overflow(page, '/admin/trust/pages', mobile);
});

await flow('branch requests and verification queues', page, async () => {
  const r1 = page.waitForResponse((r) => /\/v1\/admin\/branch-requests/.test(r.url()));
  await go(page, '/admin/trust/branches/');
  assert((await r1).ok(), 'branch requests api failed');
  const r2 = page.waitForResponse((r) => /\/v1\/admin\/verification\/candidates/.test(r.url()));
  await go(page, '/admin/trust/verification/');
  assert((await r2).ok(), 'candidates api failed');
  await page.getByLabel('Thresholds JSON').waitFor();
  await overflow(page, '/admin/trust/verification', mobile);
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
