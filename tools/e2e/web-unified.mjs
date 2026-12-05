import { resetRateLimits } from '../flows-lib.mjs';
import { BASE, ENV, launch, flow, go, assert, overflow, summary, text, sleep } from './lib.mjs';

const { browser, ctx, page } = await launch();
const mobile = [];
const MSG = process.env.MSG ?? 'http://localhost:4700';
const CREATOR_PHONE = process.env.CREATOR_PHONE ?? ENV.E2E_CREATOR_PHONE;

async function otpFor(phone) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${MSG}/__admin/otp/latest?to=${encodeURIComponent(phone)}`).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    const code = j?.otp ?? j?.code;
    if (code) return String(code);
    await sleep(700);
  }
  return null;
}

await flow('login page offers email or mobile OTP', page, async () => {
  await go(page, '/login');
  await page.getByRole('button', { name: /code|OTP/i }).first().click();
  const field = page.getByLabel(/Email or mobile/);
  await field.fill('12345');
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByText(/email or 10-digit mobile/).waitFor();
  await field.fill('9' + Date.now().toString().slice(-9));
  const resp = page.waitForResponse((r) => /\/v1\/auth\/otp\/send/.test(r.url()));
  await page.getByRole('button', { name: 'Send code' }).click();
  const r = await resp;
  const body = JSON.parse(r.request().postData() ?? '{}');
  assert(body.channel === 'sms' && /^\+91\d{10}$/.test(body.identifier), 'phone not normalised: ' + JSON.stringify(body));
  if (r.ok()) await page.waitForURL(/verify-otp/);
});

await flow('brand password login routes through welcome to dashboard', page, async () => {
  await go(page, '/login');
  await page.fill('input[name=email]', 'ananya@kaya.com');
  await page.fill('input[name=password]', ENV.SEED_DEMO_PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL(/welcome|dashboard/, { timeout: 20000 });
  await page.waitForURL(/dashboard/, { timeout: 20000 });
});

await flow('brand member is kept out of the creator area', page, async () => {
  await go(page, '/creator/');
  await page.waitForURL(/dashboard/, { timeout: 15000 });
});

await flow('welcome chooser renders for signed-in users', page, async () => {
  await go(page, '/welcome/');
  await page.waitForURL(/dashboard|welcome/);
  const t = await text(page);
  assert(/Where to today|Live campaigns|Dashboard/i.test(t) || page.url().includes('dashboard'), 'welcome did not resolve');
});

await flow('report sheet opens on a public page', page, async () => {
  const r = await page.request.get(BASE + '/v1/feed?limit=5');
  const item = (await r.json()).data.find((f) => f.page?.slug);
  assert(item, 'no page in feed');
  await go(page, `/p/?slug=${item.page.slug}`);
  await page.getByRole('button', { name: new RegExp(`Report ${item.page.name}`) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radiogroup', { name: 'Reason' }).waitFor();
  assert(await dialog.getByRole('button', { name: /Send report/ }).isDisabled(), 'send enabled without reason');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /Reviews/ }).click();
  await page.getByRole('list', { name: 'Star breakdown' }).waitFor();
  await overflow(page, '/p reviews', mobile);
});

await flow('page avatars fall back to a rose monogram', page, async () => {
  await go(page, '/feed');
  await page.locator('article').first().waitFor();
  const n = await page.locator('[data-page-avatar]').count();
  assert(n >= 1, 'no page avatars');
  const broken = await page.locator('[data-page-avatar] img').evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth === 0 && !i.classList.contains('invisible')).length);
  assert(broken === 0, `${broken} broken avatar images`);
});

await ctx.clearCookies();

await flow('creator OTP login lands in the creator area', page, async () => {
  if (!CREATOR_PHONE) {
    console.log('SKIP  creator OTP login: set CREATOR_PHONE (a seeded creator mobile) to run');
    return;
  }
  resetRateLimits();
  await go(page, '/login');
  await page.getByRole('button', { name: /code|OTP/i }).first().click();
  await page.getByLabel(/Email or mobile/).fill(CREATOR_PHONE);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.waitForURL(/verify-otp/);
  const code = await otpFor(CREATOR_PHONE.startsWith('+') ? CREATOR_PHONE : `+91${CREATOR_PHONE.slice(-10)}`);
  assert(code, 'no OTP from messaging emulator');
  await page.keyboard.type(code, { delay: 40 });
  await page.waitForURL(/creator|welcome/, { timeout: 20000 });
  await page.waitForURL(/\/creator\//, { timeout: 20000 });
  await page.locator('article').first().waitFor();
  for (const [path, re] of [
    ['/creator/applications/', /My applications/],
    ['/creator/analytics/', /Analytics/],
    ['/creator/payouts/', /Payouts/],
    ['/creator/portfolio/', /Portfolio/],
    ['/creator/socials/', /Social accounts/],
    ['/creator/hashtags/', /Hashtag intel/],
    ['/creator/rate-card/', /Rate card/],
    ['/creator/notifications/', /Notifications/],
    ['/creator/profile/', /Profile/],
    ['/creator/settings/', /Settings/],
    ['/creator/following/', /Following/],
  ]) {
    await go(page, path);
    await page.getByRole('heading', { name: re }).first().waitFor();
    await overflow(page, path, mobile);
  }
  await go(page, '/dashboard/');
  await page.waitForURL(/\/creator\//, { timeout: 15000 });
});

console.log(JSON.stringify(mobile.filter((m) => !m.ok)));
await browser.close();
process.exit(summary() ? 1 : 0);
