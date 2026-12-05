import { mkdirSync, statSync, copyFileSync, existsSync, writeFileSync, readFileSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { spawnSync } from 'node:child_process'
import { doc, backdrop, text, gradientText, glassCard, pill, chip, avatar, statTile, campaignCard, creatorCard, notification, invoiceRow, rng } from './layout.mjs'
import { ornamentSvg, ornamentEl, scatter, ornament, shade } from './ornaments.mjs'
import { icon } from './icons.mjs'
import { lockup, logoMark, wordmark, markParts, markBox } from './glyphs.mjs'
import { theme as getTheme, bgGradientCss, logoColors as LC } from './tokens.mjs'
import { renderStill, ROOT, FFMPEG } from './render.mjs'

export { LC, doc, backdrop, text, gradientText, glassCard, pill, chip, avatar, statTile, campaignCard, creatorCard, notification, invoiceRow, rng, ornamentSvg, ornamentEl, scatter, ornament, shade, icon, getTheme, bgGradientCss, ROOT }

export const OUT = join(ROOT, 'branding', 'kit')
export const TMP = join(ROOT, '.local', 'brand-art', 'K', 'tmp')
export const MAXB = 1.45 * 1024 * 1024

let uidn = 0

export function uniq(svg) {
  const p = `u${uidn++}-`
  const ids = [...new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))]
  let s = svg
  for (const id of ids) {
    const e = id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
    s = s.replace(new RegExp(`id="${e}"`, 'g'), `id="${p}${id}"`).replace(new RegExp(`url\\(#${e}\\)`, 'g'), `url(#${p}${id})`).replace(new RegExp(`href="#${e}"`, 'g'), `href="#${p}${id}"`)
  }
  return s
}

export function sized(svg, w, h) {
  return uniq(svg).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`)
}

export function lk(kind, ink, theme, { w = null, h = null } = {}) {
  const svg = lockup({ kind, ink, theme })
  const vb = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
  const r = vb[2] / vb[3]
  const W = w !== null ? w : h * r
  const H = h !== null ? h : w / r
  return { html: sized(svg, W, H), w: W, h: H, r }
}

export function lkAt(kind, ink, theme, { x, y, w = null, h = null, cx = false, style = '' }) {
  const l = lk(kind, ink, theme, { w, h })
  const left = cx ? x - l.w / 2 : x
  return { html: `<div class="abs" style="left:${left}px;top:${y}px;width:${l.w}px;height:${l.h}px;${style}">${l.html}</div>`, w: l.w, h: l.h }
}

export function mk(variant, size, style = '') {
  return `<div style="width:${size}px;height:${size}px;${style}">${sized(logoMark({ variant, size }), size, size)}</div>`
}

export function mkAt(variant, size, x, y, style = '') {
  return `<div class="abs" style="left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;${style}">${sized(logoMark({ variant, size }), size, size)}</div>`
}

export function wmAt(layout, fill, theme, { x, y, w, cx = true, style = '' }) {
  const m = wordmark({ layout, fill, theme, pad: 0.04 })
  const h = (w * m.height) / m.width
  return { html: `<div class="abs" style="left:${cx ? x - w / 2 : x}px;top:${y}px;width:${w}px;height:${h}px;${style}">${sized(m.svg, w, h)}</div>`, w, h }
}

export function orn(name, opts) {
  return ornamentEl(name, opts)
}

export function deco({ W, H, theme, seed, avoid = null, n = 10, min = 60, max = 150, margin = 30, names = null }) {
  const p = getTheme(theme)
  const items = scatter({ seed, n, width: W, height: H, min, max, margin, clay: true, avoid, names: names || ['heart', 'sparkle4', 'pearl', 'bow', 'flower', 'coin', 'crown', 'ribbonCurl', 'star5'] })
  return items.map(o => ornamentEl(o.name, { ...o, color: o.name === 'pearl' ? '#FFFFFF' : undefined })).join('')
}

export function accentLine({ line, accent, x, y, w, size, theme, align = 'center', accentScale = 1.5, gap = 1.05 }) {
  const p = getTheme(theme)
  const a = size * accentScale
  const t1 = line ? text(line, { font: 'display', size, weight: 600, color: p.ink, x, y, w, align, fit: true, lh: 1.1, theme }) : ''
  const yy = line ? y + size * gap : y
  const t2 = gradientText(accent, { size: a, theme, x, y: yy, w, align, style: 'padding:.1em 0;' })
  return { html: t1 + t2, h: (line ? size * gap : 0) + a * 1.4 }
}

export function phone({ x, y, w, vw, vh, theme, inner, tablet = false }) {
  const b = w * (tablet ? 0.03 : 0.026)
  const sw = w - 2 * b
  const s = sw / vw
  const sh = vh * s
  const h = sh + 2 * b
  const r = tablet ? w * 0.055 : w * 0.14
  const sr = Math.max(4, r - b)
  const island = tablet ? '' : `<div class="abs" style="left:${sw / 2 - sw * 0.14}px;top:${sw * 0.022}px;width:${sw * 0.28}px;height:${sw * 0.07}px;border-radius:999px;background:#0d0510;z-index:5"></div>`
  const html = `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;background:linear-gradient(145deg,#5a3358,#1a0a18 42%,#33173a);box-shadow:0 ${w * 0.04}px ${w * 0.11}px rgba(58,15,46,.5),inset 0 0 0 ${Math.max(1, w * 0.004)}px rgba(255,255,255,.2)"><div class="abs" style="left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;border-radius:${sr}px;overflow:hidden"><div class="abs" style="left:0;top:0;width:${vw}px;height:${vh}px;transform:scale(${s});transform-origin:0 0;overflow:hidden">${inner}</div>${island}</div></div>`
  return { html, h }
}

function statusBar(vw, theme) {
  const p = getTheme(theme)
  const bat = `<div class="abs" style="left:${vw - 150}px;top:44px;width:76px;height:36px;border:3px solid ${p.onSurface};border-radius:11px;opacity:.85"><div class="abs" style="left:4px;top:4px;right:16px;bottom:4px;border-radius:5px;background:${p.onSurface}"></div></div><div class="abs" style="left:${vw - 70}px;top:55px;width:7px;height:14px;border-radius:3px;background:${p.onSurface};opacity:.85"></div>`
  return text('9:41', { x: 70, y: 38, size: 40, weight: 700, theme }) + bat
}

function navBar(vw, vh, theme, active) {
  const p = getTheme(theme)
  const names = ['home', 'search', 'message', 'wallet', 'user']
  const w = vw - 80
  const h = 150
  const y = vh - 70 - h
  const inner = names.map((n, i) => {
    const cx = ((i + 0.5) * w) / 5
    const on = i === active
    const bg = on ? `background:linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]});box-shadow:0 8px 18px ${p.shadow};` : ''
    return `<div class="abs" style="left:${cx - 62}px;top:${(h - 100) / 2}px;width:124px;height:100px;border-radius:34px;display:flex;align-items:center;justify-content:center;${bg}">${icon(n, { size: 54, color: on ? p.onPrimary : p.onSurfaceVariant, stroke: 2.2 })}</div>`
  }).join('')
  return glassCard({ x: 40, y, w, h, r: 75, theme, inner })
}

function header(title, sub, vw, theme, accentWord = null) {
  const p = getTheme(theme)
  const t = text(sub, { x: 60, y: 150, size: 32, weight: 600, color: p.onSurfaceVariant, theme })
  const h = text(title, { x: 60, y: 196, w: vw - 280, size: 78, weight: 700, font: 'display', fit: true, theme })
  const av = avatar({ size: 110, x: vw - 170, y: 160, ring: true, seed: 4, theme })
  return t + h + av
}

export function screen(kind, { vw, vh, theme }) {
  const p = getTheme(theme)
  const iw = vw - 80
  const bg = `<div class="abs" style="inset:0;background:${bgGradientCss(p)}"></div><div class="abs" style="left:${-vw * 0.2}px;top:${-vw * 0.1}px;width:${vw * 1.2}px;height:${vw * 1.2}px;background:radial-gradient(circle,${p.glow},transparent 62%)"></div>`
  let c = ''
  let active = 0
  if (kind === 'discover') {
    active = 1
    c += header('Discover', 'Good morning, Maya', vw, theme)
    c += glassCard({ x: 40, y: 360, w: iw, h: 112, r: 56, theme, inner: `<div class="abs" style="left:38px;top:30px">${icon('search', { size: 52, color: p.onSurfaceVariant, stroke: 2.2 })}</div>${text('Search campaigns', { x: 118, y: 32, size: 38, color: p.onSurfaceVariant, weight: 500, theme })}` })
    c += ['For you', 'Beauty', 'Travel', 'Food'].map((l, i) => chip({ label: l, x: 40 + [0, 190, 380, 560][i], y: 508, size: 32, active: i === 0, theme })).join('')
    c += campaignCard({ x: 40, y: 620, w: iw, h: 440, theme, title: 'Spring glow launch', brand: 'Rose Atelier', budget: '$1,200', tag: 'Barter + paid', seed: 3 })
    c += campaignCard({ x: 40, y: 1100, w: iw, h: 440, theme, title: 'Summer pearl drop', brand: 'Maison Lune', budget: '$900', tag: 'Paid', seed: 8 })
    c += campaignCard({ x: 40, y: 1580, w: iw, h: 440, theme, title: 'Velvet night edit', brand: 'Aurelle', budget: '$1,500', tag: 'Barter', seed: 5 })
  } else if (kind === 'apply') {
    active = 1
    const hero = `<div class="abs" style="left:40px;top:150px;width:${iw}px;height:430px;border-radius:56px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.lavender});box-shadow:${p.shadowCss};overflow:hidden"><div class="abs" style="right:30px;top:20px">${ornamentSvg('bow', { size: 260, clay: true, color: '#FFFFFF', seed: 3 })}</div><div class="abs" style="left:50px;top:60px">${ornamentSvg('sparkle4', { size: 90, color: '#FFFFFF' })}</div>${text('Spring glow launch', { x: 50, y: 260, w: iw - 100, size: 62, weight: 700, font: 'display', color: '#FFFFFF', fit: true, theme })}${text('Rose Atelier', { x: 50, y: 346, size: 36, weight: 600, color: '#FFFFFFD0', theme })}</div>`
    c += hero
    c += ['Barter + paid', '2 reels', '7 days'].map((l, i) => chip({ label: l, x: 40 + [0, 290, 470][i], y: 620, size: 32, theme })).join('')
    const bars = [0.92, 0.8, 0.64].map((f, i) => `<div class="abs" style="left:44px;top:${210 + i * 44}px;width:${(iw - 88) * f}px;height:20px;border-radius:10px;background:${p.chip}"></div>`).join('')
    c += glassCard({ x: 40, y: 740, w: iw, h: 380, r: 48, theme, inner: `${text('Your pitch', { x: 44, y: 36, size: 44, weight: 700, font: 'display', theme })}${text('Hi Rose Atelier, I would love to bring this to life with a warm, glowy storytelling reel.', { x: 44, y: 106, w: iw - 88, size: 32, color: p.onSurfaceVariant, lh: 1.3, theme })}${bars}` })
    c += glassCard({ x: 40, y: 1160, w: iw, h: 150, r: 48, theme, inner: `${text('Your rate', { x: 44, y: 24, size: 30, weight: 600, color: p.onSurfaceVariant, theme })}${text('$1,200', { x: 44, y: 62, size: 60, weight: 700, font: 'display', theme })}${chip({ label: 'Suggested', x: iw - 250, y: 52, size: 28, theme })}` })
    c += pill({ label: 'Send pitch', x: 40, y: 1370, w: iw, h: 130, size: 46, theme, icon: 'send' })
  } else if (kind === 'dashboard') {
    active = 0
    c += header('Dashboard', 'Hello, Maya', vw, theme)
    const tw = (iw - 36) / 2
    c += statTile({ label: 'Earnings', value: '$4,820', delta: '+12%', x: 40, y: 360, w: tw, h: 200, theme, id: 'a' })
    c += statTile({ label: 'Active deals', value: '7', delta: '+2', x: 40 + tw + 36, y: 360, w: tw, h: 200, theme, id: 'b' })
    c += statTile({ label: 'Reach', value: '128K', delta: '+8%', x: 40, y: 596, w: tw, h: 200, theme, id: 'c' })
    c += statTile({ label: 'Rating', value: '4.9', delta: '+0.1', x: 40 + tw + 36, y: 596, w: tw, h: 200, theme, id: 'd' })
    const heights = [0.35, 0.5, 0.42, 0.7, 0.55, 0.85, 0.65]
    const bw = (iw - 88 - 6 * 22) / 7
    const bars = heights.map((f, i) => `<div class="abs" style="left:${44 + i * (bw + 22)}px;top:${300 - 220 * f}px;width:${bw}px;height:${220 * f}px;border-radius:${bw / 2}px;background:linear-gradient(180deg,${i === 5 ? p.accent : p.lavender},${i === 5 ? p.primary : p.accentSoft})"></div>`).join('')
    c += glassCard({ x: 40, y: 836, w: iw, h: 400, r: 48, theme, inner: `${text('This week', { x: 44, y: 28, size: 40, weight: 700, font: 'display', theme })}${bars}` })
    c += notification({ x: 40, y: 1276, w: iw, h: 140, theme, title: 'New offer accepted', body: 'Rose Atelier approved your pitch', ic: 'bell' })
  } else if (kind === 'payouts') {
    active = 3
    c += header('Payouts', 'Your earnings', vw, theme)
    c += `<div class="abs" style="left:40px;top:360px;width:${iw}px;height:420px;border-radius:56px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]});box-shadow:${p.shadowCss};overflow:hidden"><div class="abs" style="right:20px;top:-10px">${ornamentSvg('coin', { size: 250, clay: true, color: p.gold, seed: 2 })}</div>${text('Available balance', { x: 50, y: 60, size: 34, weight: 600, color: '#FFFFFFD8', theme })}${text('$2,480.50', { x: 50, y: 116, w: iw - 100, size: 110, weight: 700, font: 'display', color: '#FFFFFF', fit: true, theme })}${pill({ label: 'Withdraw', x: 50, y: 270, w: 340, h: 96, size: 38, theme, style: 'background:#FFFFFF;color:' + p.primary + ';box-shadow:none' })}</div>`
    c += text('Recent', { x: 50, y: 830, size: 46, weight: 700, font: 'display', theme })
    const rows = [['Invoice #2041', 'Paid today', '$480.00'], ['Invoice #2038', 'Paid Mar 12', '$1,200.00'], ['Invoice #2033', 'Paid Mar 04', '$320.00'], ['Invoice #2029', 'Processing', '$900.00']]
    rows.forEach((r, i) => { c += invoiceRow({ x: 40, y: 910 + i * 140, w: iw, h: 120, theme, title: r[0], sub: r[1], amount: r[2], status: i === 3 ? 'Pending' : 'Paid' }) })
  } else {
    active = 4
    const cw = Math.min(iw, 720)
    c += creatorCard({ x: (vw - cw) / 2, y: 160, w: cw, h: 800, theme, name: 'Maya Rose', handle: '@mayarose', stats: ['128K', '6.4%', '4.9'], seed: 2 })
    c += ['Verified', 'Top rated', 'Beauty', 'Lifestyle'].map((l, i) => chip({ label: l, x: 40 + [0, 230, 470, 640][i] * (iw / 820), y: 1010, size: 30, active: i === 0, theme })).join('')
    const rows = [['file', 'Portfolio'], ['wallet', 'Payout method'], ['sliders', 'Settings']]
    rows.forEach((r, i) => { c += glassCard({ x: 40, y: 1110 + i * 150, w: iw, h: 124, r: 44, theme, inner: `<div class="abs" style="left:34px;top:26px;width:72px;height:72px;border-radius:24px;background:${p.accentSoft};display:flex;align-items:center;justify-content:center">${icon(r[0], { size: 38, color: p.primary, stroke: 2.2 })}</div>${text(r[1], { x: 134, y: 36, size: 36, weight: 600, theme })}` }) })
  }
  return bg + c + statusBar(vw, theme) + navBar(vw, vh, theme, active)
}

export const screenKinds = ['discover', 'apply', 'dashboard', 'payouts', 'profile']

export const captions = {
  discover: ['Discover brands', 'you will love'],
  apply: ['Pitch in', 'seconds'],
  dashboard: ['Everything in', 'one place'],
  payouts: ['Get paid', 'on time'],
  profile: ['Show off your', 'glow']
}

export function storeShot({ W, H, kind, theme = 'light', tablet = false, seed = 3 }) {
  const p = getTheme(theme)
  const [line, acc] = captions[kind]
  const size = W * (tablet ? 0.062 : 0.074)
  const cap = accentLine({ line, accent: acc, x: W * 0.06, y: H * 0.05, w: W * 0.88, size, theme, accentScale: 1.55 })
  const y0 = H * 0.05 + cap.h + H * 0.012
  const pw = W * (tablet ? 0.78 : 0.8)
  const vw = tablet ? 1300 : 900
  const bw = pw * (tablet ? 0.03 : 0.026)
  const s = (pw - 2 * bw) / vw
  const vh = (H - y0 - bw + H * 0.012) / s
  const ph = phone({ x: (W - pw) / 2, y: y0, w: pw, vw, vh, theme, inner: screen(kind, { vw, vh, theme }), tablet })
  const items = [['heart', W * 0.09, H * 0.03, W * 0.1, -14], ['sparkle4', W * 0.92, H * 0.045, W * 0.08, 0], ['pearl', W * 0.06, H * 0.2, W * 0.05, 0], ['bow', W * 0.94, H * 0.17, W * 0.1, 12]]
  const ox = items.map((o, i) => ornamentEl(o[0], { x: o[1], y: o[2], size: o[3], rot: o[4], clay: true, seed: seed + i, color: o[0] === 'pearl' ? '#FFFFFF' : o[0] === 'sparkle4' ? '#F2C46D' : undefined })).join('')
  return backdrop({ theme, width: W, height: H, glitter: 34, bokeh: 4, seed }) + ox + cap.html + ph.html
}

export function stage(theme, W, H, seed = 5, extra = {}) {
  return backdrop({ theme, width: W, height: H, seed, glitter: extra.glitter ?? 30, bokeh: extra.bokeh ?? 4 })
}

const OUTLINE = 'filter:drop-shadow(5px 0 0 #fff) drop-shadow(-5px 0 0 #fff) drop-shadow(0 5px 0 #fff) drop-shadow(0 -5px 0 #fff) drop-shadow(4px 4px 0 #fff) drop-shadow(-4px -4px 0 #fff) drop-shadow(4px -4px 0 #fff) drop-shadow(-4px 4px 0 #fff) drop-shadow(0 10px 12px rgba(58,15,46,.3))'

function stk(inner) {
  return `<div class="abs" style="left:0;top:0;width:512px;height:512px;${OUTLINE}">${inner}</div>`
}

function centre(inner, size, x = 256, y = 256, rot = 0) {
  return `<div class="abs" style="left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px">${inner}</div>`
}

function o(name, size, opts = {}, x = 256, y = 256) {
  return centre(ornamentSvg(name, { size, ...opts }), size, x, y)
}

function clayDisc(color, d = 380, x = 256, y = 256) {
  return `<div class="abs" style="left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;border-radius:50%;background:radial-gradient(circle at 34% 26%,${shade(color, 0.55)},${color} 48%,${shade(color, -0.22)});box-shadow:inset 0 -10px 22px ${shade(color, -0.3)}55"></div><div class="abs" style="left:${x - d * 0.3}px;top:${y - d * 0.4}px;width:${d * 0.26}px;height:${d * 0.14}px;border-radius:50%;background:#fff;opacity:.55;transform:rotate(-30deg)"></div>`
}

function iconSticker(name, color, sparkle = true) {
  return stk(clayDisc(color) + `<div class="abs" style="left:${256 - 105}px;top:${256 - 105}px">${icon(name, { size: 210, color: '#FFFFFF', stroke: 1.9, solid: true })}</div>` + (sparkle ? o('sparkle4', 110, { color: '#F2C46D', clay: true, seed: 2 }, 420, 96) : ''))
}

function bubble(label, c1, c2, { size = 150, fg = '#FFFFFF', extra = '', italic = false, font = 'display', check = false, w = 380, h = 250 } = {}) {
  const x = (512 - w) / 2
  const y = 100
  const tail = `<div class="abs" style="left:${x + 54}px;top:${y + h - 18}px;width:0;height:0;border-left:30px solid transparent;border-right:36px solid transparent;border-top:70px solid ${c2};transform:skewX(-14deg)"></div>`
  const body = `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${h * 0.42}px;background:linear-gradient(145deg,${c1},${c2});box-shadow:inset 0 6px 0 rgba(255,255,255,.45),inset 0 -10px 18px ${shade(c2, -0.3)}66"></div>`
  const ck = check ? `<div class="abs" style="left:${x + w - 130}px;top:${y + (h - 100) / 2}px">${icon('check', { size: 100, color: fg, stroke: 3.6 })}</div>` : ''
  const tw = check ? w - 170 : w - 70
  const tx = check ? x + 40 : x + 35
  const t = text(label, { font, size, weight: 700, color: fg, italic, x: tx, y: y + (h - size * 1.1) / 2, w: tw, align: check ? 'left' : 'center', fit: true, lh: 1.1 })
  return stk(tail + body + t + ck + extra)
}

export const stickers = [
  ['heart_pink', () => stk(o('heart', 390, { color: '#FF4D9D', clay: true, seed: 1 }))],
  ['heart_lavender', () => stk(o('heart', 390, { color: '#B79CFF', clay: true, seed: 2, rot: -8 }))],
  ['heart_gold', () => stk(o('heart', 390, { color: '#F2C46D', clay: true, seed: 3, rot: 8 }))],
  ['heart_berry', () => stk(o('heart', 390, { color: '#D6277F', clay: true, seed: 4 }))],
  ['sparkles_gold', () => stk(o('sparkleCluster', 400, { color: '#F2C46D', color2: '#FF8DC2' }))],
  ['sparkles_pink', () => stk(o('sparkleCluster', 400, { color: '#FF4D9D', color2: '#F2C46D' }))],
  ['sparkles_lavender', () => stk(o('sparkleCluster', 400, { color: '#B79CFF', color2: '#FF4D9D' }))],
  ['sparkles_clay', () => stk(o('sparkle4', 300, { color: '#FF8DC2', clay: true, seed: 5 }, 220, 290) + o('sparkle4', 170, { color: '#F2C46D', clay: true, seed: 6 }, 380, 150) + o('sparkle4', 100, { color: '#B79CFF', clay: true, seed: 7 }, 388, 360))],
  ['bow_pink', () => stk(o('bow', 420, { color: '#FF4D9D', clay: true, seed: 8 }))],
  ['bow_lavender', () => stk(o('bow', 420, { color: '#B79CFF', clay: true, seed: 9 }))],
  ['bow_gold', () => stk(o('bow', 420, { color: '#F2C46D', clay: true, seed: 10 }))],
  ['ribbon_pink', () => stk(o('ribbonCurl', 400, { color: '#FF4D9D', stroke: 16 }))],
  ['ribbon_lavender', () => stk(o('ribbonCurl', 400, { color: '#B79CFF', stroke: 16, rot: 180 }))],
  ['pearls', () => stk(o('pearl', 190, { color: '#FFD0E4', clay: true, seed: 1 }, 190, 190) + o('pearl', 170, { color: '#FFD0E4', clay: true, seed: 2 }, 330, 220) + o('pearl', 150, { color: '#FFD0E4', clay: true, seed: 3 }, 250, 340) + o('pearl', 100, { color: '#FFD0E4', clay: true, seed: 4 }, 380, 350))],
  ['pearl', () => stk(o('pearl', 380, { color: '#FFD0E4', clay: true, seed: 5 }))],
  ['crown', () => stk(o('crown', 420, { color: '#F2C46D', clay: true, seed: 11 }))],
  ['coin', () => stk(o('coin', 400, { color: '#F2C46D', clay: true, seed: 12 }))],
  ['camera', () => iconSticker('camera', '#FF4D9D')],
  ['bag', () => iconSticker('bag', '#B79CFF')],
  ['megaphone', () => iconSticker('megaphone', '#FF8DC2')],
  ['bubble_yay', () => bubble('yay', '#FF8DC2', '#FF4D9D', { size: 170, extra: o('sparkle4', 100, { color: '#F2C46D', clay: true, seed: 2 }, 410, 110) })],
  ['bubble_new', () => bubble('new', '#C4B0FF', '#8F6CFF', { size: 170, extra: o('star5', 90, { color: '#F2C46D', clay: true, seed: 3 }, 410, 110) })],
  ['bubble_hot', () => bubble('hot', '#FF7DA0', '#F43F5E', { size: 170, extra: o('heart', 90, { color: '#FFFFFF', clay: true, seed: 4 }, 410, 110) })],
  ['bubble_paid', () => bubble('paid', '#34D399', '#0E9F63', { size: 140, check: true })],
  ['bubble_verified', () => bubble('verified', '#8FA8FF', '#5B6CFF', { size: 100, check: true, w: 420, h: 240 })],
  ['live', () => stk(`<div class="abs" style="left:56px;top:176px;width:400px;height:160px;border-radius:80px;background:linear-gradient(145deg,#FF5D7D,#E11D48);box-shadow:inset 0 6px 0 rgba(255,255,255,.4)"></div><div class="abs" style="left:96px;top:226px;width:60px;height:60px;border-radius:50%;background:#fff"></div>${text('LIVE', { x: 176, y: 214, w: 240, size: 92, weight: 800, color: '#FFFFFF', fit: true, ls: 4 })}`)],
  ['star_badge', () => stk(o('star5', 440, { color: '#F2C46D', clay: true, seed: 13 }) + text('5.0', { x: 156, y: 218, w: 200, size: 104, weight: 700, font: 'display', color: '#5A2646', align: 'center', fit: true }))],
  ['v_badge', () => stk(`<div class="abs" style="left:56px;top:56px;width:400px;height:400px;border-radius:50%;background:linear-gradient(145deg,#FFF1BF,#F2C46D 50%,#C9973A)"></div><div class="abs" style="left:84px;top:84px;width:344px;height:344px;border-radius:50%;background:#FFF8FB"></div>${mkAt('colour', 270, 256, 256)}${o('sparkle4', 90, { color: '#FF4D9D', clay: true, seed: 3 }, 418, 100)}`)],
  ['flower', () => stk(o('flower', 420, { color: '#FF8DC2', color2: '#F2C46D', clay: true, seed: 14 }))],
  ['thank_you', () => stk(`<div class="abs" style="left:34px;top:170px;width:444px;height:170px;border-radius:30px;background:linear-gradient(145deg,#FF6FB5,#D6277F);box-shadow:inset 0 6px 0 rgba(255,255,255,.4)"></div>${text('thank you', { font: 'script', size: 124, weight: 400, color: '#FFFFFF', x: 50, y: 188, w: 412, align: 'center', fit: true, lh: 1.25 })}${o('bow', 130, { color: '#F2C46D', clay: true, seed: 5 }, 70, 190)}`)]
]

export function stickerDoc(name) {
  const f = stickers.find(s => s[0] === name)
  return f[1]()
}

function qpng(file, args) {
  const r = spawnSync(FFMPEG, ['-y', '-v', 'error', '-i', file, ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr)
}

export function finalize(tmp, dest, transparent) {
  mkdirSync(dirname(dest), { recursive: true })
  if (transparent) {
    copyFileSync(tmp, dest)
    return
  }
  qpng(tmp, ['-pix_fmt', 'rgb24', '-compression_level', '9', dest])
  if (statSync(dest).size <= MAXB) return
  const dithers = ['sierra2_4a', 'bayer:bayer_scale=5', 'none']
  for (const d of dithers) {
    qpng(tmp, ['-vf', `split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=${d}`, '-pix_fmt', 'pal8', '-compression_level', '9', dest])
    if (statSync(dest).size <= MAXB) return
  }
  qpng(tmp, ['-vf', `split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none`, '-pix_fmt', 'pal8', '-compression_level', '9', dest])
}

export const produced = []

export async function emit(rel, { W, H, theme = 'light', body, css = '', transparent = false, scale = 1, bg = null, group = '', use = '' }) {
  const html = doc({ width: W, height: H, theme, body, css, transparent, bg })
  const dest = join(OUT, rel)
  mkdirSync(TMP, { recursive: true })
  const tmp = join(TMP, rel.replace(/[^\w.]/g, '_'))
  const metaFile = join(ROOT, 'branding', 'generated', 'K-meta.json')
  const prior = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {}
  if (process.env.K_RESUME && prior[rel] && existsSync(dest)) return rel
  let last = null
  for (let k = 0; k < 4; k++) {
    try {
      await renderStill({ html, width: W, height: H, theme, scale, transparent, out: tmp })
      last = null
      break
    } catch (e) {
      last = e
    }
  }
  if (last) throw last
  finalize(tmp, dest, transparent)
  const size = statSync(dest).size
  const rec = { rel, w: W * scale, h: H * scale, bytes: size, transparent, group, use }
  produced.push(rec)
  const cur = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {}
  cur[rel] = rec
  mkdirSync(dirname(metaFile), { recursive: true })
  writeFileSync(metaFile, JSON.stringify(cur, null, 1))
  return rel
}

export async function pool(tasks, n = 2) {
  let i = 0
  const worker = async () => {
    while (i < tasks.length) {
      const k = i++
      await tasks[k]()
    }
  }
  await Promise.all(Array.from({ length: n }, worker))
}

export function tileSvg(kind) {
  const T = 1024
  const r = rng({ hearts: 11, bows: 23, mono: 37, glitter: 41 }[kind])
  const defs = []
  const uses = []
  let bg = '#FFDDEB'
  const items = []
  const cols = { hearts: 4, bows: 3, mono: 4, glitter: 9 }[kind]
  const cell = T / cols
  if (kind === 'hearts') {
    const names = ['heart', 'sparkle4', 'heart', 'pearl', 'sparkleCluster', 'heart', 'glitter', 'heart']
    const colors = ['#FF4D9D', '#F2C46D', '#B79CFF', '#FFFFFF', '#FF8DC2', '#D6277F', '#FFFFFF', LC.background]
    for (let i = 0; i < cols; i++) for (let j = 0; j < cols; j++) {
      const k = (i * 3 + j * 5) % names.length
      items.push({ name: names[k], color: colors[k], x: (i + 0.5) * cell + (r() - 0.5) * cell * 0.3, y: (j + 0.5) * cell + (r() - 0.5) * cell * 0.3, size: 70 + r() * 70, rot: (r() - 0.5) * 40, clay: names[k] === 'heart' || names[k] === 'pearl' })
    }
  } else if (kind === 'bows') {
    bg = '#FFD0E4'
    const names = ['bow', 'pearl', 'ribbonCurl', 'bow', 'petal', 'sparkle4']
    const colors = ['#FF4D9D', '#FFFFFF', '#B79CFF', '#FFFFFF', '#FF8DC2', '#F2C46D']
    for (let i = 0; i < cols; i++) for (let j = 0; j < cols; j++) {
      const k = (i * 2 + j * 3) % names.length
      items.push({ name: names[k], color: colors[k], x: (i + 0.5) * cell + (j % 2 ? cell * 0.25 : -cell * 0.25) + (r() - 0.5) * 20, y: (j + 0.5) * cell + (r() - 0.5) * 20, size: names[k] === 'bow' ? 200 : 120, rot: (r() - 0.5) * 30, clay: names[k] !== 'ribbonCurl' && names[k] !== 'sparkle4' })
    }
  } else if (kind === 'glitter') {
    bg = '#FFB3D1'
    for (let i = 0; i < 70; i++) {
      const c = ['#FFFFFF', '#F2C46D', LC.background, '#EFE2FF', '#FFFFFF'][Math.floor(r() * 5)]
      items.push({ name: i % 3 === 0 ? 'sparkle4' : 'glitter', color: c, x: r() * T, y: r() * T, size: 18 + r() * 60, rot: r() * 40, clay: false })
    }
  }
  if (kind === 'mono') {
    bg = '#FFB3D1'
    const mp1 = markParts({ variant: 'colour', id: 'tm1' })
    const mp2 = markParts({ variant: 'white', id: 'tm2' })
    const b = markBox
    const d = 150
    defs.push(mp1.defs, mp2.defs)
    defs.push(`<g id="mv1"><svg width="${d}" height="${d}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${mp1.body}</svg></g>`)
    defs.push(`<g id="mv2"><svg width="${d}" height="${d}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${mp2.body}</svg></g>`)
    for (let i = 0; i < cols; i++) for (let j = 0; j < cols; j++) {
      const x = (i + 0.5) * cell + (j % 2 ? cell * 0.5 : 0) - d / 2 - (j % 2 ? 0 : 0)
      const y = (j + 0.5) * cell - d / 2
      for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) {
        const px = x + dx
        const py = y + dy
        if (px > T || py > T || px + d < 0 || py + d < 0) continue
        uses.push(`<use href="#${(i + j) % 2 ? 'mv2' : 'mv1'}" x="${px.toFixed(1)}" y="${py.toFixed(1)}"/>`)
      }
      const sx = x + d / 2 + cell / 2 - (j % 2 ? cell : 0)
      const sy = y + d / 2 + cell / 2
      items.push({ name: 'sparkle4', color: '#FFFFFF', x: sx, y: sy, size: 44, rot: 0, clay: false })
    }
  }
  items.forEach((it, i) => {
    const op = { color: it.color, clay: it.clay, seed: i + 1, id: `ti${i}`, color2: '#F2C46D', stroke: 12 }
    const { defs: d, body } = ornament(it.name, op)
    const sc = it.size / 120
    defs.push(`<defs>${d}</defs><g id="it${i}" transform="scale(${sc.toFixed(3)}) rotate(${it.rot.toFixed(1)})">${body}</g>`)
    for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) {
      const px = it.x + dx
      const py = it.y + dy
      if (px < -it.size || py < -it.size || px > T + it.size || py > T + it.size) continue
      uses.push(`<use href="#it${i}" x="${px.toFixed(1)}" y="${py.toFixed(1)}"/>`)
    }
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T} ${T}" width="${T}" height="${T}"><defs>${defs.join('')}</defs><rect width="${T}" height="${T}" fill="${bg}"/>${uses.join('')}</svg>`
}

export function dataUri(file, mime = 'image/png') {
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`
}
