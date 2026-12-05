import { launch, flow, go, assert, adminLogin, overflow, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
await adminLogin(page);

await flow('revenue dashboard shows KPIs and range switch', page, async () => {
  const resp = page.waitForResponse((r) => /\/v1\/admin\/revenue\?/.test(r.url()));
  await go(page, '/admin/monetization/revenue/');
  assert((await resp).ok(), 'revenue api failed');
  await page.getByText('MRR', { exact: true }).waitFor();
  await page.getByRole('tab', { name: '90d' }).click();
  await page.waitForResponse((r) => /range=90d/.test(r.url()));
  await overflow(page, '/admin/monetization/revenue', mobile);
});

await flow('plans list and editor', page, async () => {
  await go(page, '/admin/monetization/plans/');
  const edit = page.getByRole('button', { name: /^Edit/ }).first();
  await edit.waitFor();
  await edit.click();
  await page.getByRole('dialog').getByLabel(/Entitlements/).waitFor();
  await page.keyboard.press('Escape');
  await overflow(page, '/admin/monetization/plans', mobile);
});

await flow('gem packs, coupons and boost inventory render', page, async () => {
  await go(page, '/admin/monetization/packs/');
  await page.getByRole('button', { name: 'New pack' }).click();
  await page.getByRole('dialog').getByLabel('Gems').waitFor();
  await page.keyboard.press('Escape');
  await go(page, '/admin/monetization/coupons/');
  await page.getByRole('button', { name: 'New coupon' }).click();
  await page.getByRole('dialog').getByLabel('Code').fill('x');
  await page.getByText(/3–32 capital/).waitFor();
  await page.keyboard.press('Escape');
  await go(page, '/admin/monetization/boosts/');
  await page.getByLabel('Gems / day').first().waitFor();
  await overflow(page, '/admin/monetization/boosts', mobile);
});

await flow('orders, subscriptions and gem grant validation', page, async () => {
  await go(page, '/admin/monetization/orders/');
  await page.getByLabel('Order status').waitFor();
  await page.getByRole('tab', { name: 'Subscriptions' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('tab', { name: 'Grant gems' }).click();
  await page.getByRole('button', { name: 'Grant gems' }).click();
  await page.getByText(/Paste the user or brand ID/).waitFor();
  await overflow(page, '/admin/monetization/orders', mobile);
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
