import { resetApprovals, SHOTS, seedKycFile, sql, text, launch, flow, go, assert, adminLogin, overflow, stepUp, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);
sql("update creators set kyc_status='pending' where name='Arjun Kapoor'");
sql("update creator_kyc set status='pending', decided_at=null, reject_reason=null where creator_id=(select id from creators where name='Arjun Kapoor')");
await seedKycFile('Arjun Kapoor');
resetApprovals();
await adminLogin(page);

function dateIn(n) {
  return new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
}

await flow('brands onboard + verify', page, async () => {
  await go(page, '/admin/brands/new/');
  await page.waitForTimeout(800);
  await page.fill('input[name=name]', `E2E Brand ${stamp}`);
  await page.fill('input[name=ownerEmail]', `owner${stamp}@e2e-brand.test`);
  await page.fill('input[name=ownerName]', 'E2E Owner');
  await page.locator('select[name=category]').selectOption({ index: 1 });
  await page.locator('select[name=state]').selectOption({ index: 1 });
  await page.fill('input[name=city]', 'Pune').catch(async () => {
    await page.locator('select[name=city]').selectOption({ index: 1 });
  });
  await overflow(page, '/admin/brands/new', mobile);
  await page.getByRole('button', { name: /Create brand/ }).click();
  await page.waitForURL(/brands\/view/, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Verify brand' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verify', exact: true }).click();
  await stepUp(page);
  await page.waitForTimeout(1500);
  assert(!(await page.getByRole('button', { name: 'Verify brand' }).count()), 'still unverified');
  await overflow(page, '/admin/brands/view', mobile);
});

await flow('brands list tabs', page, async () => {
  await go(page, '/admin/brands/');
  await page.waitForTimeout(1200);
  for (const t of ['To verify', 'Verified', 'All']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(600);
  }
  await overflow(page, '/admin/brands', mobile);
});

await flow('campaign create on behalf', page, async () => {
  await go(page, '/admin/campaigns/new/');
  await page.waitForTimeout(1200);
  await page.fill('input[placeholder="Search brands"]', 'Kaya');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Kaya/ }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=title]', `E2E Admin Campaign ${stamp}`);
  await page.fill('input[placeholder*="1 reel"]', '1 Reel');
  await page.getByRole('button', { name: 'Add deliverable' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=amount]', '4000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Nano/ }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=deadline]', dateIn(25));
  await page.fill('textarea[name=guidelines]', 'Post a reel tagging the brand within seven days of receiving the product, with required hashtags.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.waitForURL(/campaigns\/view/, { timeout: 20000 });
  await page.waitForTimeout(1500);
  assert(/E2E Admin Campaign/.test(await text(page)), 'campaign not shown');
  await overflow(page, '/admin/campaigns/view', mobile);
});

await flow('campaigns list', page, async () => {
  await go(page, '/admin/campaigns/');
  await page.waitForTimeout(1200);
  for (const t of ['Review', 'Live', 'Draft', 'All']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(500);
  }
  await overflow(page, '/admin/campaigns', mobile);
});

await flow('approvals queue approve + shortlist + reject', page, async () => {
  await go(page, '/admin/approvals/');
  await page.waitForTimeout(1500);
  const rows = page.getByRole('button', { name: 'More actions' });
  const n = await rows.count();
  assert(n >= 3, 'queue too small ' + n);
  await rows.first().click();
  await page.getByRole('menuitem', { name: 'Approve' }).click();
  await page.waitForTimeout(1500);
  await rows.first().click();
  await page.getByRole('menuitem', { name: 'Shortlist' }).click();
  await page.waitForTimeout(1500);
  await rows.first().click();
  await page.getByRole('menuitem', { name: /Reject/ }).click();
  const d = page.getByRole('dialog');
  await d.locator('textarea').fill('E2E rejection reason ' + stamp);
  await d.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.waitForTimeout(1800);
  assert((await rows.count()) < n, 'queue did not shrink');
  await overflow(page, '/admin/approvals', mobile);
});

await flow('execution kanban move', page, async () => {
  await go(page, '/admin/execution/');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Move to Content submitted' }).click();
  const d = page.getByRole('dialog');
  await d.locator('textarea').fill('E2E note ' + stamp);
  await d.getByRole('button', { name: 'Update stage' }).click();
  await d.waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1200);
  await overflow(page, '/admin/execution', mobile);
});

await flow('kyc queue + doc viewer watermark + approve/reject', page, async () => {
  await go(page, '/admin/kyc/');
  await page.waitForTimeout(1500);
  for (const t of ['Rejected', 'Verified', 'Not started', 'Pending']) {
    await page.getByText(t, { exact: true }).first().click();
    await page.waitForTimeout(500);
  }
  await page.getByText('Arjun Kapoor').first().click();
  await page.waitForURL(/kyc\/view/, { timeout: 15000 });
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'View PAN card' }).click();
  await stepUp(page);
  await page.waitForTimeout(2500);
  const wm = await page.evaluate(() => {
    const t = document.body.textContent ?? '';
    return /watermark|Velvet Pitch.*(KYC|staff)|admin@/i.test(t) || !!document.querySelector('[class*=watermark],[data-watermark]');
  });
  assert(wm, 'no watermark evidence in viewer');
  await page.screenshot({ path: SHOTS + 'kyc-viewer.png' });
  await page.getByRole('button', { name: 'Close viewer' }).click();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  const d = page.getByRole('dialog');
  await d.locator('textarea').fill('E2E blurred document ' + stamp);
  await d.getByRole('button', { name: 'Reject', exact: true }).click();
  await stepUp(page);
  await page.waitForTimeout(1500);
  await overflow(page, '/admin/kyc/view', mobile);
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
