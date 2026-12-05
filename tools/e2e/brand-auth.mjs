import { text, launch, flow, go, assert, brandLogin, overflow, DEMO, summary, BASE } from './lib.mjs';

const { browser, ctx, page, net } = await launch();
const mobile = [];

await flow('brand login wrong password', page, async () => {
  await go(page, '/login');
  await page.fill('input[name=email]', 'ananya@kaya.com');
  await page.fill('input[name=password]', 'WrongPass#123');
  await page.click('button[type=submit]');
  await page.waitForFunction(() => /match|invalid|incorrect|wrong|failed/i.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
  assert(/login/.test(page.url()), 'left login page');
  await overflow(page, '/login', mobile);
});

await flow('brand 401 redirects to login', page, async () => {
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.goto(BASE + '/dashboard', { waitUntil: 'load' });
  await p2.waitForURL(/login/, { timeout: 15000 });
  await c2.close();
});

await flow('brand forgot password', page, async () => {
  await go(page, '/forgot');
  await page.fill('input[name=email]', 'ananya@kaya.com');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1500);
  const t = await text(page);
  assert(/check|sent|if an account|email/i.test(t), 'no confirmation: ' + t.slice(0, 200));
  await overflow(page, '/forgot', mobile);
});

await flow('brand signup validation', page, async () => {
  await go(page, '/signup');
  await page.click('button[type=submit]');
  await page.waitForTimeout(800);
  const t = await text(page);
  assert(/required|enter|valid|at least|must/i.test(t), 'no validation text: ' + t.slice(0, 300));
  assert(/signup/.test(page.url()), 'navigated away');
  await page.fill('input[name=password]', 'Abcdefg#12345');
  await page.fill('input[name=confirm]', 'Different#12345');
  await page.click('button[type=submit]');
  await page.waitForTimeout(800);
  assert(/match/i.test(await text(page)), 'no mismatch error');
  await overflow(page, '/signup', mobile);
});

await flow('brand login success + cookies', page, async () => {
  await brandLogin(page, 'ananya@kaya.com');
  const cookies = await ctx.cookies();
  const names = cookies.map((c) => c.name);
  console.log('   cookies', cookies.map((c) => `${c.name}:${c.httpOnly ? 'H' : '-'}${c.secure ? 'S' : '-'}`).join(' '));
  const https = BASE.startsWith('https:');
  const auth = cookies.filter((c) => /^(__Host-)?velvet_(at|rt)$/.test(c.name));
  assert(auth.length >= 1, 'no velvet auth cookie: ' + names);
  for (const c of auth) {
    assert(c.httpOnly, c.name + ' not HttpOnly');
    if (c.name.startsWith('__Host-')) assert(c.secure && c.path === '/', c.name + ' violates __Host- rules');
    else assert(!https, c.name + ' must use the __Host- prefix over https');
  }
});

console.log(JSON.stringify(mobile));
await browser.close();
process.exit(summary() ? 1 : 0);
