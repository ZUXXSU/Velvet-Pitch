import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BASE, DEMO, launch, adminLogin, brandLogin } from './lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const AREAS = arg('area', 'brand,creator,admin').split(',');
const WIDTHS = arg('widths', '360,390,768,1280,1536').split(',').map(Number);
const THEMES = arg('themes', 'light,dark').split(',');
const SHOTS = process.argv.includes('--no-shots') ? null : fileURLToPath(new URL('../../.local/shots/overflow/', import.meta.url));
const OUT = fileURLToPath(new URL('../../.local/shots/overflow/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const ROUTES = {
  brand: '/dashboard /feed /campaigns /campaigns/new /campaigns/view /applicants /applicants/view /billing /boosts /gems /leaderboard /notifications /pages /pages/new /pages/edit /plans /pricing /referrals /reports /rewards /search /settings /team'.split(' '),
  creator: '/creator /creator/analytics /creator/applications /creator/applications/view /creator/boosts /creator/campaign /creator/following /creator/gems /creator/hashtags /creator/leaderboard /creator/notifications /creator/payouts /creator/plans /creator/portfolio /creator/profile /creator/rate-card /creator/referrals /creator/rewards /creator/search /creator/settings /creator/socials'.split(' '),
  public: '/login /signup /forgot /reset /verify-otp /welcome /legal/privacy /legal/terms /invite/accept /p'.split(' '),
  admin: '/overview /approvals /audit /brands /brands/new /brands/view /campaign-requests /campaigns /campaigns/new /campaigns/view /creators /creators/view /execution /fee-rules /integrations /kyc /kyc/view /moderation /monetization/boosts /monetization/coupons /monetization/orders /monetization/packs /monetization/plans /monetization/revenue /payouts /payouts/batches /payouts/discrepancies /privacy /privacy/dsr /privacy/incidents /reports /roles /settings /staff /trust/branches /trust/enforcement /trust/pages /trust/reports /trust/verification'
    .split(' ')
    .map((r) => '/admin' + r),
};
function inspect() {
  const tips = [...document.querySelectorAll('[data-overflow-tooltip]')];
  for (const t of tips) t.style.setProperty('display', 'none', 'important');
  const vw = document.documentElement.clientWidth;
  const out = [];
  const desc = (el) => {
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 4).join('.') : '';
    const t = (el.innerText || el.getAttribute?.('aria-label') || '').trim().slice(0, 40).replace(/\s+/g, ' ');
    return `${el.tagName.toLowerCase()}${c ? '.' + c : ''}${t ? ` "${t}"` : ''}`;
  };
  const visible = (el, r) => r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  const inScroller = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
    return false;
  };
  if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: 'page-hscroll', detail: `${document.documentElement.scrollWidth} > ${vw}` });

  const all = document.body.querySelectorAll('*');
  for (const el of all) {
    if (el.closest('[aria-hidden=true],[data-sonner-toaster],svg,.sr-only')) continue;
    const r = el.getBoundingClientRect();
    if (!visible(el, r)) continue;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && cs.textOverflow !== 'ellipsis' && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && ![...el.querySelectorAll('img')].some((i) => !i.complete)) {
      const kind = cs.overflowX === 'visible' ? 'content-spill' : 'content-clipped';
      if (!(kind === 'content-clipped' && el.scrollWidth - el.clientWidth < 3)) out.push({ kind, el: desc(el), detail: `${el.scrollWidth} > ${el.clientWidth}` });
    }
    if (r.right > vw + 1 && r.left < vw && cs.position !== 'fixed' && !inScroller(el)) out.push({ kind: 'offscreen', el: desc(el), detail: `right=${Math.round(r.right)} vw=${vw}` });
    const bs = cs.boxShadow;
    if (bs && bs !== 'none') {
      let ext = 0;
      for (const part of bs.split(/,(?![^(]*\))/)) {
        if (/inset/.test(part)) continue;
        const nums = part.replace(/rgba?\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)/g, '').match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
        const [x = 0, y = 0, blur = 0, spread = 0] = nums;
        if (blur === 0 && spread === 0 && x === 0 && y === 0) continue;
        ext = Math.max(ext, spread + blur * 0.6 + Math.max(Math.abs(x), Math.abs(y)));
      }
      if (ext >= 2) {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ps = getComputedStyle(p);
          if (ps.overflowX === 'visible' && ps.overflowY === 'visible') continue;
          if (ps.overflowX === 'clip' && ps.overflowClipMargin && ps.overflowClipMargin !== '0px') break;
          const pr = p.getBoundingClientRect();
          const sx = /auto|scroll/.test(ps.overflowX) && p.scrollWidth > p.clientWidth + 1;
          const sy = /auto|scroll/.test(ps.overflowY) && p.scrollHeight > p.clientHeight + 1;
          const gaps = [];
          if (!sx) gaps.push(r.left - pr.left, pr.right - r.right);
          if (!sy) gaps.push(r.top - pr.top, pr.bottom - r.bottom);
          const gap = gaps.length ? Math.min(...gaps) : Infinity;
          if (gap < ext * 0.5 && gap > -r.height) out.push({ kind: 'shadow-clipped', el: desc(el), detail: `gap=${Math.round(gap)} shadow=${Math.round(ext)} by ${desc(p)}` });
          break;
        }
      }
    }
    if (el.scrollHeight > el.clientHeight + 3 && cs.overflowY === 'hidden' && cs.webkitLineClamp === 'none' && el.children.length === 0 && el.textContent.trim()) out.push({ kind: 'text-clipped-y', el: desc(el), detail: `${el.scrollHeight} > ${el.clientHeight}` });
  }
  for (const img of document.images) {
    const r = img.getBoundingClientRect();
    if (!img.complete || !img.naturalWidth || r.width < 48) continue;
    const fit = getComputedStyle(img).objectFit;
    if (fit !== 'cover') continue;
    const ar = img.naturalWidth / img.naturalHeight, br = r.width / r.height;
    const loss = 1 - Math.min(ar, br) / Math.max(ar, br);
    if (loss > 0.45) out.push({ kind: 'image-cropped', el: desc(img), detail: `loses ${Math.round(loss * 100)}% (natural ${img.naturalWidth}x${img.naturalHeight}, box ${Math.round(r.width)}x${Math.round(r.height)})` });
  }
  for (const t of tips) t.style.removeProperty('display');
  const seen = new Set();
  return out.filter((f) => (seen.has(f.kind + f.el) ? false : seen.add(f.kind + f.el)));
}

async function loggedIn(area) {
  const s = await launch();
  if (area === 'brand') await brandLogin(s.page, process.env.AUDIT_BRAND ?? 'ananya@kaya.com');
  if (area === 'creator') {
    const WEB = { 'X-Client': 'web', 'X-CSRF': '1' };
    const MAIL = process.env.EMU ?? 'http://127.0.0.1:4567';
    const email = process.env.AUDIT_CREATOR ?? 'nehaglows@velvet-demo.test';
    await fetch(`${MAIL}/__mail`, { method: 'DELETE' });
    const sent = await s.page.request.post(BASE + '/v1/auth/otp/send', { headers: WEB, data: { channel: 'email', identifier: email, purpose: 'login' } });
    if (!sent.ok()) throw new Error(`otp send ${sent.status()}`);
    const { otpId } = await sent.json();
    let code = null;
    for (let i = 0; i < 20 && !code; i++) {
      await new Promise((r) => setTimeout(r, 700));
      const mails = await (await fetch(`${MAIL}/__mail`)).json().catch(() => []);
      code = mails.map((m) => /\b(\d{6})\b/.exec(String(m.raw).replace(/=\r?\n/g, ''))?.[1]).filter(Boolean).pop() ?? null;
    }
    if (!code) throw new Error(`no otp mail for ${email}`);
    const v = await s.page.request.post(BASE + '/v1/auth/otp/verify', { headers: WEB, data: { otpId, code } });
    if (!v.ok()) throw new Error(`otp verify ${v.status()}`);
    await s.page.goto(BASE + '/creator/');
    await s.page.waitForURL(/\/creator/, { timeout: 20000 });
  }
  if (area === 'admin') await adminLogin(s.page);
  return s;
}

const report = [];
for (const area of AREAS) {
  const sets = area === 'brand' ? ['brand', 'public'] : [area];
  let s;
  try {
    s = await loggedIn(area);
  } catch (e) {
    console.log(`SKIP  ${area}: login failed: ${e.message.split('\n')[0]}`);
    continue;
  }
  const { page, browser } = s;
  for (const set of sets) {
    const ctx = set === 'public' ? await browser.newContext() : null;
    const p = ctx ? await ctx.newPage() : page;
    for (const theme of THEMES) {
      await p.goto(BASE + (set === 'admin' ? '/admin/login' : '/login'));
      await p.evaluate((t) => localStorage.setItem('velvet-theme-mode', t), theme);
      for (const route of ROUTES[set]) {
        for (const w of WIDTHS) {
          await p.setViewportSize({ width: w, height: w < 768 ? 844 : 900 });
          try {
            await p.goto(BASE + route + '/', { waitUntil: 'load' });
            await p.waitForTimeout(1200);
          } catch (e) {
            report.push({ set, route, w, theme, findings: [{ kind: 'load-error', detail: e.message.split('\n')[0] }] });
            continue;
          }
          await p.mouse.move(0, 0);
          const findings = await p.evaluate(inspect).catch(async () => { await p.waitForTimeout(1200); return p.evaluate(inspect); });
          const url = new URL(p.url()).pathname;
          if (SHOTS) await p.screenshot({ path: `${SHOTS}${set}${route.replace(/\//g, '_')}_${w}_${theme}.png`, fullPage: true });
          report.push({ set, route, landed: url, w, theme, findings });
          if (findings.length) console.log(`WARN  ${set} ${route} ${w} ${theme}: ${findings.map((f) => f.kind + ' ' + (f.el ?? '') + ' ' + f.detail).join(' | ').slice(0, 400)}`);
        }
      }
    }
    if (ctx) await ctx.close();
  }
  await browser.close();
}

writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
const bad = report.filter((r) => r.findings.length);
console.log(`\nRESULT ${report.length - bad.length} clean, ${bad.length} with findings (report: ${OUT}report.json)`);
process.exit(Math.min(bad.length, 100));
