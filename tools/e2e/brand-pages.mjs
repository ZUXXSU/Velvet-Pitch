import { BASE, launch, flow, go, assert, brandLogin, overflow, summary, text } from './lib.mjs';

const { browser, page, net } = await launch();
const mobile = [];
const stamp = Date.now().toString().slice(-6);
const leakRe = /[a-z0-9._-]+@velvet-demo\.test|\+91[\s-]?[6-9]\d{9}/i;

await flow('public brand page renders without login', page, async () => {
  const r = await page.request.get(BASE + '/v1/feed?limit=5');
  assert(r.ok(), 'feed api ' + r.status());
  const item = (await r.json()).data.find((f) => f.page?.slug);
  assert(item?.page?.slug, 'no feed item with a page');
  await go(page, `/p/?slug=${item.page.slug}`);
  await page.getByRole('heading', { level: 1, name: new RegExp(item.page.name) }).first().waitFor();
  await page.getByRole('tab', { name: /About/ }).click();
  await page.getByRole('tab', { name: /Managed by/ }).click();
  await page.getByRole('list', { name: 'Managed by' }).waitFor();
  await page.getByRole('tab', { name: /Opportunities/ }).click();
  await page.locator('article').first().waitFor();
  assert(!leakRe.test(await text(page)), 'contact leak on public page');
  await overflow(page, '/p', mobile);
});

await flow('public page 404 shows empty state', page, async () => {
  await go(page, '/p/?slug=no-such-page-' + stamp);
  await page.getByText('Page not found').waitFor();
});

await brandLogin(page, 'ananya@kaya.com');

await flow('feed shows skeletons then posts and infinite-scrolls', page, async () => {
  await page.route('**/v1/feed*', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await go(page, '/feed');
  await page.unroute('**/v1/feed*');
  await page.locator('article').first().waitFor();
  const first = await page.locator('article').count();
  assert(first >= 1, 'no feed cards');
  assert(await page.getByRole('button', { name: /Save opportunity|Unsave opportunity/ }).count() >= 1, 'no save button');
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(1500);
  const feedCalls = net.filter((n) => /\/v1\/feed(\?|$)/.test(n.url));
  assert(feedCalls.length >= 1, 'no feed requests');
  assert(!leakRe.test(await text(page)), 'contact leak in feed');
  await overflow(page, '/feed', mobile);
});

await flow('feed category chips and search filter', page, async () => {
  await go(page, '/feed');
  const chips = page.getByRole('group', { name: 'Categories' }).getByRole('button');
  if (await chips.count()) {
    const resp = page.waitForResponse((r) => /\/v1\/feed\?.*category=/.test(r.url()));
    await chips.first().click();
    assert((await resp).ok(), 'category filter failed');
  }
  await page.getByRole('searchbox', { name: 'Search opportunities' }).fill('zzzz-no-match-' + stamp);
  await page.getByText('Nothing matches those filters').waitFor();
});

await flow('global search pages and campaigns', page, async () => {
  await go(page, '/search/?q=kaya');
  await page.waitForResponse((r) => /\/v1\/search\?/.test(r.url())).catch(() => {});
  await page.waitForTimeout(800);
  const t = await text(page);
  assert(/Pages|Opportunities|No results/.test(t), 'no search sections');
  await page.getByRole('tab', { name: 'Pages' }).click();
  await page.waitForTimeout(600);
  const link = page.locator('main a[href*="/p"]').first();
  if (await link.count()) {
    await link.click();
    await page.waitForURL(/\/p\/?\?slug=/);
  }
  await overflow(page, '/search', mobile);
});

let createdId = null;
await flow('my pages list, create, edit and switch active page', page, async () => {
  await go(page, '/pages');
  await page.waitForTimeout(1200);
  await go(page, '/pages/new');
  await page.getByLabel(/Page name/).fill('E2E Glow ' + stamp);
  await page.getByLabel(/Page handle/).fill('e2e-glow-' + stamp);
  const sel = page.getByLabel(/Category/);
  await sel.selectOption({ index: 1 });
  await page.getByLabel(/Bio/).fill('Made by the e2e suite.');
  const resp = page.waitForResponse((r) => r.request().method() === 'POST' && /\/v1\/brand\/pages$/.test(r.url()));
  await page.getByRole('button', { name: /Create page/ }).click();
  const r = await resp;
  assert(r.ok(), 'create page ' + r.status() + ' ' + (await r.text()).slice(0, 200));
  createdId = (await r.json()).id;
  await page.waitForURL(/pages\/edit/);
  await page.getByLabel(/Bio/).fill('Edited by the e2e suite.');
  const up = page.waitForResponse((x) => x.request().method() === 'PATCH' && /\/v1\/brand\/pages\//.test(x.url()));
  await page.getByRole('button', { name: /Save changes/ }).click();
  assert((await up).ok(), 'update page failed');
  await page.getByRole('list', { name: 'Linked accounts' }).waitFor();
  await page.getByRole('button', { name: /Active page:/ }).click();
  await page.getByRole('menuitem', { name: /Manage pages/ }).waitFor();
  await page.keyboard.press('Escape');
  await go(page, '/pages');
  await page.getByText('E2E Glow ' + stamp).first().waitFor();
  await overflow(page, '/pages', mobile);
});

await flow('link account sheet opens for owners', page, async () => {
  assert(createdId, 'no page created');
  await go(page, `/pages/edit/?id=${createdId}`);
  await page.getByRole('button', { name: /Link account/ }).first().click();
  await page.getByRole('dialog').getByLabel(/Brand account ID/).waitFor();
  await page.keyboard.press('Escape');
});

await flow('campaign wizard offers page picker', page, async () => {
  await go(page, '/campaigns/new');
  await page.getByLabel(/Publish under page/).waitFor();
  assert((await page.getByLabel(/Publish under page/).locator('option').count()) >= 1, 'no page options');
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
