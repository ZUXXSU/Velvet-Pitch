import { text, launch, flow, go, assert, brandLogin, overflow, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);
await brandLogin(page, 'ananya@kaya.com');

function dateIn(n) {
  const d = new Date(Date.now() + n * 864e5);
  return d.toISOString().slice(0, 10);
}

async function wizard(kind, finish) {
  await go(page, '/campaigns/new');
  await page.getByRole('radio', { name: new RegExp('^' + kind, 'i') }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=title]', `E2E ${kind} ${stamp}`);
  await page.fill('input[aria-label="Add deliverable"]', '1 Reel (30s)');
  await page.getByRole('button', { name: 'Add deliverable' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=amount]', kind === 'Paid' ? '5000' : '3000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('group', { name: 'Follower tiers' }).or(page.locator('[aria-label="Follower tiers"]')).getByRole('button').first().click().catch(async () => {
    await page.getByText(/Nano/).first().click();
  });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[name=deadline]', dateIn(20));
  await page.fill('textarea[name=guidelines]', 'Tag us, use #velvet, post within 7 days of receiving the product. Share raw footage on request.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForTimeout(500);
  await overflow(page, `/campaigns/new review ${kind}`, mobile);
  await finish();
}

await flow('wizard paid -> save draft', page, () =>
  wizard('Paid', async () => {
    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.waitForURL(/campaigns\/view|campaigns\/?$/, { timeout: 20000 });
    await page.waitForTimeout(1500);
    assert(/E2E Paid/.test(await text(page)), 'draft title missing after save');
    await page.getByRole('button', { name: 'Campaign actions' }).click();
    await page.getByRole('menuitem', { name: 'Publish campaign' }).click();
    await page.waitForTimeout(2000);
    assert(/Live|Review/i.test(await text(page)), 'draft not published');
  }),
);

await flow('wizard barter -> publish', page, () =>
  wizard('Barter', async () => {
    await page.getByRole('button', { name: 'Publish campaign' }).click();
    await page.waitForURL(/campaigns\/view|campaigns\/?$/, { timeout: 20000 });
    await page.waitForTimeout(1500);
    assert(/E2E Barter/.test(await text(page)), 'published title missing: ' + page.url());
  }),
);

await flow('campaign list tabs + search', page, async () => {
  await go(page, '/campaigns');
  await page.waitForTimeout(1000);
  for (const t of ['Draft', 'Live', 'Completed', 'Paused']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(700);
  }
  await page.getByRole('tab', { name: 'Draft' }).click();
  await page.waitForTimeout(800);
  assert(/E2E Paid/.test(await text(page)), 'draft campaign not in Draft tab');
  await page.getByRole('tab', { name: 'Live' }).click();
  await page.fill('input[aria-label="Search campaigns"]', 'E2E Barter');
  await page.waitForTimeout(1200);
  assert(/E2E Barter/.test(await text(page)), 'search did not find barter');
  await overflow(page, '/campaigns', mobile);
});

console.log(JSON.stringify(mobile));
await browser.close();
process.exit(summary() ? 1 : 0);
