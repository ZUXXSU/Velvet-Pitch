import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(root, 'backend', 'package.json'));
const { chromium } = require('playwright-core');
const { authenticator } = require('otplib');

const env = Object.fromEntries(
  readFileSync(path.join(root, '.env'), 'utf8')
    .split('\n')
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
    }),
);

const origin = process.env.ORIGIN ?? 'http://localhost:8090';
const tag = process.env.TAG ?? 'after';
const out = path.join(root, '.local', 'shots', tag);
const widths = (process.env.WIDTHS ?? '320,390,768,1280').split(',').map(Number);
const themes = (process.env.THEMES ?? 'light,dark').split(',');
const only = process.env.APP;
const headerOnly = process.env.HEADER_ONLY === '1';
const report = [];
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const brandPublic = ['/', '/login/', '/signup/', '/forgot/', '/reset/', '/verify-otp/', '/mfa/', '/invite/accept/', '/legal/privacy/', '/legal/terms/', '/missing-page/'];
const brandAuthed = ['/dashboard/', '/campaigns/', '/campaigns/new/', '/campaigns/view/', '/applicants/', '/applicants/view/', '/notifications/', '/reports/', '/billing/', '/team/', '/settings/'];
const adminPublic = ['/login/', '/forgot/', '/reset/', '/mfa/', '/invite/accept/', '/missing-page/'];
const adminAuthed = [
  '/overview/', '/approvals/', '/audit/', '/brands/', '/brands/new/', '/brands/view/', '/campaign-requests/', '/campaigns/', '/campaigns/new/', '/campaigns/view/',
  '/creators/', '/creators/view/', '/execution/', '/fee-rules/', '/integrations/', '/kyc/', '/kyc/view/', '/moderation/', '/payouts/', '/payouts/batches/',
  '/payouts/discrepancies/', '/privacy/', '/privacy/dsr/', '/privacy/incidents/', '/reports/', '/roles/', '/settings/', '/staff/',
];

async function api(ctx, method, url, body, token) {
  const res = await ctx.request.fetch(`${origin}/v1${url}`, {
    method,
    data: body,
    headers: token && token !== 'cookie' ? { authorization: `Bearer ${token}`, 'X-Client': 'web', 'X-CSRF': '1' } : { 'X-Client': 'web', 'X-CSRF': '1' },
  });
  return res.ok() ? res.json().catch(() => null) : null;
}

function firstId(payload) {
  const d = payload?.data ?? payload;
  const arr = Array.isArray(d) ? d : (d?.items ?? d?.results ?? []);
  return arr?.[0]?.id ?? null;
}

async function login(ctx, email, password, totpSecret) {
  let r = await api(ctx, 'POST', '/auth/login', { email, password });
  r = r?.data ?? r;
  if (r?.mfaToken) {
    r = await api(ctx, 'POST', '/auth/mfa/verify', { mfaToken: r.mfaToken, code: authenticator.generate(totpSecret) });
    r = r?.data ?? r;
  }
  return r?.accessToken ?? (r?.user ? 'cookie' : null);
}

async function shoot(browser, app, base, routes, creds, idMap) {
  let state = null;
  if (creds) {
    for (let i = 0; i < 4 && !state; i++) {
      const lc = await browser.newContext();
      const tk = await login(lc, creds.email, creds.password, creds.totp);
      if (tk) state = await lc.storageState();
      await lc.close();
      if (!state) await new Promise((r) => setTimeout(r, 30000));
    }
  }
  for (const theme of themes) {
    for (const width of widths) {
      const ctx = await browser.newContext({
        viewport: { width, height: width < 700 ? 900 : 800 },
        deviceScaleFactor: 2,
        colorScheme: theme,
        ...(state ? { storageState: state } : {}),
      });
      await ctx.addInitScript((t) => {
        try {
          localStorage.setItem('velvet-theme-mode', t);
        } catch {
          return;
        }
      }, theme);
      let token = null;
      let ids = idMap;
      if (creds) {
        if (!state) console.log(`login failed ${app}`);
      }
      const page = await ctx.newPage();
      for (const r of routes.filter((x) => !process.env.ROUTES || process.env.ROUTES.split(',').includes(x))) {
        const needsId = r.endsWith('/view/');
        let url = `${origin}${base}${r}`;
        if (needsId) {
          const id = ids?.[r];
          if (!id) continue;
          url += `?id=${id}`;
        }
        await page.goto(url, { waitUntil: 'load', timeout: 15000 }).catch(() => null);
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme).catch(() => null);
        await page.waitForTimeout(900);
        const ov = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const bad = [];
          for (const el of document.querySelectorAll('body *')) {
            const b = el.getBoundingClientRect();
            if (b.width === 0 || b.height === 0) continue;
            const cs = getComputedStyle(el);
            if (cs.position === 'fixed' && (b.right > vw + 1 || b.left < -1)) { bad.push(el.tagName + '.' + String(el.className).slice(0, 60) + ' fixed'); continue; }
            let p = el.parentElement, scroll = false, clipBox = null;
            while (p && p !== document.body) {
              const o = getComputedStyle(p).overflowX;
              if (o === 'auto' || o === 'scroll') { scroll = true; break; }
              if ((o === 'hidden' || o === 'clip') && !clipBox) clipBox = p.getBoundingClientRect();
              p = p.parentElement;
            }
            if (getComputedStyle(el).textOverflow === 'ellipsis' || (el.parentElement && getComputedStyle(el.parentElement).textOverflow === 'ellipsis' && el.tagName === 'SPAN')) continue;
            if (scroll || el.closest('[aria-hidden="true"]')) continue;
            const lim = clipBox ? Math.min(clipBox.right, vw) : vw;
            const limL = clipBox ? Math.max(clipBox.left, 0) : 0;
            if (el.closest('svg') && el.tagName !== 'svg') continue;
            if (b.right > lim + 1 || b.left < limL - 1) bad.push(el.tagName + '.' + String(el.className.baseVal ?? el.className).slice(0, 60) + ' [' + Math.round(b.left) + ',' + Math.round(b.right) + '] ' + (el.textContent || '').trim().slice(0, 25));
          }
          return { doc: document.documentElement.scrollWidth > vw, els: bad.slice(0, 6) };
        }).catch(() => ({ doc: false, els: [] }));
        if (ov.doc || ov.els.length) report.push({ app, route: r, theme, width, ...ov });
        const name = `${app}${r === '/' ? '-home' : r.replace(/\//g, '-').replace(/-$/, '')}__${theme}-${width}.png`;
        mkdirSync(out, { recursive: true });
        if (headerOnly) await page.screenshot({ path: path.join(out, name), clip: { x: 0, y: 0, width, height: 120 } });
        else await page.screenshot({ path: path.join(out, name), fullPage: false });
      }
      await ctx.close();
    }
  }
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

const brandCreds = { email: process.env.BRAND_EMAIL ?? 'ananya@kaya.com', password: env.SEED_DEMO_PASSWORD };
const adminCreds = { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD, totp: env.SEED_ADMIN_TOTP_SECRET };

async function discover(creds, paths) {
  const ctx = await browser.newContext();
  const token = await login(ctx, creds.email, creds.password, creds.totp);
  const map = {};
  for (const [route, endpoint] of Object.entries(paths)) {
    map[route] = firstId(await api(ctx, 'GET', endpoint, undefined, token));
  }
  await ctx.close();
  return map;
}

if (!only || only === 'brand') {
  const ids = await discover(brandCreds, { '/campaigns/view/': '/brand/campaigns', '/applicants/view/': '/brand/applications' });
  await shoot(browser, 'brand', '', brandPublic, null, null);
  await shoot(browser, 'brand', '', brandAuthed, brandCreds, ids);
}
if (!only || only === 'admin') {
  const ids = await discover(adminCreds, {
    '/brands/view/': '/admin/brands',
    '/campaigns/view/': '/admin/campaigns',
    '/creators/view/': '/admin/creators',
    '/kyc/view/': '/admin/creators',
  });
  await shoot(browser, 'admin', '/admin', adminPublic, null, null);
  await shoot(browser, 'admin', '/admin', adminAuthed, adminCreds, ids);
}
if (process.env.OVERFLOW) writeFileSync(path.join(root, '.local', 'shots', `overflow-${tag}.json`), JSON.stringify(report, null, 1));
await browser.close();
