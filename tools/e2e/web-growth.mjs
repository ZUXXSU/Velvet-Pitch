import { BASE, launch, flow, go, assert, brandLogin, overflow, summary } from './lib.mjs';

const { browser, page } = await launch();
const mobile = [];
const live = async (path) => (await page.request.get(BASE + '/v1' + path)).status() !== 404;

await flow('public pricing page renders', page, async () => {
  await go(page, '/pricing/');
  await page.getByRole('heading', { name: /Plans that make you/ }).waitFor();
  await page.getByRole('tab', { name: 'For creators' }).click();
  await overflow(page, '/pricing', mobile);
});

await brandLogin(page, 'ananya@kaya.com');

await flow('plans page with period toggle and subscription panel', page, async () => {
  await go(page, '/plans/');
  await page.getByRole('heading', { name: 'Plans' }).waitFor();
  if (await live('/store/catalog')) {
    await page.getByRole('tablist', { name: 'Billing period' }).waitFor();
    await page.getByText('Best value').waitFor();
    await page.getByRole('region', { name: 'Your subscription' }).or(page.getByLabel('Your subscription')).first().waitFor();
    const choose = page.getByRole('button', { name: 'Choose' }).first();
    if (await choose.count()) {
      await choose.click();
      await page.getByRole('dialog').getByLabel('Coupon').waitFor();
      await page.keyboard.press('Escape');
    }
  }
  await overflow(page, '/plans', mobile);
});

await flow('gem shop with packs and wallet history', page, async () => {
  await go(page, '/gems/');
  await page.getByRole('heading', { name: 'Gem shop' }).waitFor();
  if (await live('/wallet')) await page.getByLabel('Wallet history').waitFor();
  await overflow(page, '/gems', mobile);
});

await flow('boost builder previews reach and cost', page, async () => {
  await go(page, '/boosts/');
  await page.getByRole('heading', { name: 'Boosts', exact: true }).first().waitFor();
  if (await live('/boosts/products')) {
    await page.getByTestId('reach').waitFor();
    const before = await page.getByTestId('reach').innerText();
    await page.getByLabel('City').selectOption({ index: 1 });
    await page.waitForTimeout(300);
    assert((await page.getByTestId('reach').innerText()) !== before, 'reach preview did not react to audience');
  }
  await overflow(page, '/boosts', mobile);
});

await flow('referrals, rewards and leaderboard pages', page, async () => {
  for (const [path, name] of [
    ['/referrals/', 'Referrals'],
    ['/rewards/', 'Rewards'],
    ['/leaderboard/', 'Leaderboard'],
  ]) {
    await go(page, path);
    await page.getByRole('heading', { name }).waitFor();
    await overflow(page, path, mobile);
  }
  if (await live('/achievements')) await page.goto(BASE + '/rewards/').then(() => page.getByLabel('Daily streak').waitFor());
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
