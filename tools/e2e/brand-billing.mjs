import { SHOTS, sql, text, launch, flow, go, assert, brandLogin, adminLogin, stepUp, overflow, summary } from './lib.mjs';

const { browser, ctx, page } = await launch();
const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const admin = await adminCtx.newPage();
admin.setDefaultTimeout(15000);
const mobile = [];

async function setProvider(provider) {
  await go(admin, '/admin/integrations/');
  await admin.waitForTimeout(2500);
  const sel = admin.locator('main select').first();
  if ((await sel.inputValue()) !== provider) {
    await sel.selectOption(provider);
    await admin.getByRole('button', { name: 'Save' }).first().click();
    await stepUp(admin);
    await admin.waitForTimeout(1500);
  }
  await go(admin, '/admin/integrations/');
  await admin.waitForTimeout(2000);
  assert((await admin.locator('main select').first().inputValue()) === provider, 'provider not saved: ' + provider);
}

async function payOne(provider, number) {
  await go(page, '/billing');
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: 'Pending' }).click();
  await page.waitForTimeout(1000);
  const row = page.locator('main').getByText(number).first();
  await row.waitFor();
  await page.locator('main tr, main li, main [role=row]').filter({ hasText: number }).getByRole('button', { name: 'Pay now' }).first().click();
  await page.waitForTimeout(3000);
  const body = await text(page);
  assert(new RegExp(provider === 'cashfree' ? 'Cashfree' : 'Razorpay', 'i').test(body), 'checkout not for ' + provider);
  const payBtn = page.getByRole('button', { name: /^Pay ₹/ }).or(page.getByRole('button', { name: /Pay/ }).last());
  await page.screenshot({ path: SHOTS + `checkout-${provider}.png` });
  await payBtn.last().click();
  await page.waitForFunction(() => /Payment received|now paid|processing/i.test(document.body.textContent ?? ''), null, { timeout: 30000 });
}

sql("update invoices set status='pending', paid_at=null, amount_paid_paise=0 where number in ('VP/2026-27/0008','VP/2026-27/0005') and status='paid'");
await adminLogin(admin);
await brandLogin(page, 'alisha.gill@pulsefit.test');

await flow('billing pay via Cashfree checkout', page, async () => {
  await setProvider('cashfree');
  await payOne('cashfree', 'VP/2026-27/0008');
  await go(page, '/billing');
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: 'Paid' }).click();
  await page.waitForTimeout(1500);
  assert(/VP\/2026-27\/0008/.test(await text(page)), 'invoice not in Paid tab');
  await overflow(page, '/billing', mobile);
});

await flow('billing pay via Razorpay checkout', page, async () => {
  await setProvider('razorpay');
  await payOne('razorpay', 'VP/2026-27/0005');
  await go(page, '/billing');
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: 'Paid' }).click();
  await page.waitForTimeout(1500);
  assert(/VP\/2026-27\/0005/.test(await text(page)), 'invoice not in Paid tab');
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
