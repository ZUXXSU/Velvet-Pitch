import { glassCard, text, chip, avatar, abs } from './layout.mjs'
import { theme as getTheme, logo } from './tokens.mjs'
import { icon } from './icons.mjs'
import { ornamentEl, ornamentSvg } from './ornaments.mjs'
import { families } from './fonts.mjs'

const f = n => Math.round(n * 100) / 100

export const cssC = th => {
  const p = getTheme(th)
  return `.hl{font-family:${families.display};font-weight:600;letter-spacing:-1.5px;line-height:1.02;color:${p.onSurface}}.hl em{font-style:italic;font-weight:500;color:${p.primary}}.flo{font-family:${families.script};line-height:1.15;background:linear-gradient(90deg,${p.wordmark[0]},${p.wordmark[1]});-webkit-background-clip:text;background-clip:text;color:transparent}.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}.bar{transform-box:fill-box;transform-origin:50% 100%}.ringp{transform-box:fill-box;transform-origin:center}.sweep{pointer-events:none}`
}

export function headline(html, { x = 0, y = 0, w = 900, size = 110, align = 'left', cls = '', style = '' } = {}) {
  return `<div class="hl abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(w)}px;font-size:${size}px;text-align:${align};${style}">${html}</div>`
}

export function flourish(str, { x = 0, y = 0, w = 900, size = 84, align = 'left', cls = '', style = '' } = {}) {
  return `<div class="flo abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(w)}px;font-size:${size}px;text-align:${align};${style}">${str}</div>`
}

export function orn(name, o = {}) {
  const { fl = null, ...rest } = o
  const vars = fl ? `--amp:${fl.amp || 14};--k:${fl.k || 1};--ph:${fl.ph || 0};--tilt:${fl.tilt || 3};` : ''
  return ornamentEl(name, { clay: name !== 'glitter' && name !== 'sparkle4' && name !== 'ribbonCurl', ...rest, cls: `${fl ? 'fl ' : ''}${rest.cls || ''}`, style: `${vars}${rest.style || ''}` })
}

function shell(inner, { x = 0, y = 0, w, h, s = 1, cls = '', style = '', th = 'light', r = 32, tint = null, solid = false }) {
  const gc = glassCard({ x: 0, y: 0, w, h, r, theme: th, inner, tint, solid })
  return `<div class="abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(w * s)}px;height:${f(h * s)}px;${style}"><div class="abs" style="left:0;top:0;width:${w}px;height:${h}px;transform:scale(${s});transform-origin:0 0">${gc}</div></div>`
}

const okChip = (label, x, y, size = 22) => chip({ label, x, y, size, color: '#D7F5E6', style: 'color:#0E7A47' })
const bubble = (ic, x, y, sz, th, col = null) => {
  const p = getTheme(th)
  return `<div class="abs" style="left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;border-radius:${sz * 0.32}px;background:${col || `linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]})`};display:flex;align-items:center;justify-content:center;box-shadow:inset 0 2px 0 rgba(255,255,255,.4)">${icon(ic, { size: sz * 0.52, color: '#fff', stroke: 2.1 })}</div>`
}
const btn = (label, ic, x, y, w, h, th, size = 34) => {
  const p = getTheme(th)
  return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:999px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]});box-shadow:0 12px 28px ${p.shadow},inset 0 2px 0 rgba(255,255,255,.45);display:flex;align-items:center;justify-content:center;gap:14px;font-family:${families.body};font-weight:700;font-size:${size}px;color:${p.onPrimary}">${ic ? icon(ic, { size: size * 1.05, color: p.onPrimary, stroke: 2.3 }) : ''}<span>${label}</span></div>`
}
const field = (label, value, x, y, w, th) => {
  const p = getTheme(th)
  return `${text(label, { x, y, size: 20, weight: 600, color: p.onSurfaceVariant, theme: th })}<div class="abs" style="left:${x}px;top:${y + 30}px;width:${w}px;height:76px;border-radius:24px;background:${p.mode === 'light' ? '#FFFFFF' : '#2B1630'};border:2px solid ${p.outline};display:flex;align-items:center;padding:0 24px;font-family:${families.body};font-weight:600;font-size:30px;color:${p.onSurface}">${value}</div>`
}

export function applyCard(th, o = {}) {
  const p = getTheme(th)
  const w = 720
  const h = 560
  const band = `<div class="abs" style="left:0;top:0;width:${w}px;height:230px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.lavender})"><div class="abs" style="right:36px;top:24px">${ornamentSvg('bow', { size: 190, clay: true, color: '#FFFFFF', seed: 4 })}</div><div class="abs" style="left:40px;top:36px">${ornamentSvg('sparkle4', { size: 64, color: '#FFFFFF' })}</div><div class="abs" style="left:110px;top:130px">${ornamentSvg('heart', { size: 56, color: '#FFD0E4', clay: true, seed: 6 })}</div></div>`
  const inner = `${band}${chip({ label: 'Beauty · Reels', x: 28, y: 176, size: 20, theme: th, color: 'rgba(255,255,255,.92)' })}${text('Spring glow launch', { x: 30, y: 252, size: 42, weight: 600, font: 'display', theme: th })}${text('Rosé Atelier · Mumbai', { x: 30, y: 312, size: 24, color: p.onSurfaceVariant, theme: th })}${chip({ label: 'Barter + paid', x: 30, y: 378, size: 22, theme: th })}${text('₹25,000', { x: w - 300, y: 366, w: 270, size: 44, weight: 700, align: 'right', font: 'display', color: p.primary, theme: th })}${btn('Apply now', 'send', 30, 454, w - 60, 78, th, 32)}`
  return shell(inner, { ...o, w, h, th })
}

export function creditsChip(th, o = {}) {
  const p = getTheme(th)
  const w = 330
  const h = 96
  const inner = `<div class="abs" style="left:14px;top:12px">${ornamentSvg('coin', { size: 72, clay: true, color: '#F2C46D', seed: 5 })}</div>${text('3 credits', { x: 104, y: 14, size: 32, weight: 700, theme: th })}${text('1 per application', { x: 104, y: 54, size: 20, color: p.onSurfaceVariant, theme: th })}`
  return shell(inner, { ...o, w, h, th, r: 40 })
}

export function payoutCard(th, o = {}) {
  const p = getTheme(th)
  const w = 720
  const h = 540
  const rows = [['Reel · Spring glow', '₹15,000'], ['Story set · 3 frames', '₹10,000']]
    .map(([a, b], i) => `<div class="abs" style="left:30px;top:${356 + i * 80}px;width:${w - 60}px;height:68px;border-radius:22px;background:${p.mode === 'light' ? 'rgba(255,217,234,.55)' : 'rgba(90,38,70,.7)'}">${bubble('check', 12, 10, 48, th, '#17B26A')}${text(a, { x: 74, y: 17, size: 26, weight: 600, theme: th })}${text(b, { x: w - 300, y: 15, w: 240, size: 30, weight: 700, align: 'right', font: 'display', theme: th })}</div>`).join('')
  const inner = `${bubble('wallet', 30, 30, 96, th)}${text('Payout received', { x: 148, y: 36, size: 30, weight: 700, theme: th })}${text('Rosé Atelier', { x: 148, y: 78, size: 24, color: p.onSurfaceVariant, theme: th })}${okChip('Paid on time', w - 250, 44, 22)}${text('₹25,000', { x: 30, y: 160, size: 124, weight: 700, font: 'display', theme: th })}${text('Credited to HDFC ••4821', { x: 34, y: 300, size: 24, color: p.onSurfaceVariant, theme: th })}${rows}`
  return shell(inner, { ...o, w, h, th })
}

export function scoreCard(th, o = {}) {
  const p = getTheme(th)
  const w = 720
  const h = 540
  const id = `sc${Math.floor((o.x || 0) + (o.y || 0))}`
  const ring = `<svg class="abs" style="left:34px;top:48px" width="320" height="320" viewBox="0 0 320 320"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="${p.lavender}"/></linearGradient></defs><circle cx="160" cy="160" r="128" fill="none" stroke="${p.accentSoft}" stroke-width="30"/><circle class="ringp" cx="160" cy="160" r="128" fill="none" stroke="url(#${id})" stroke-width="30" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="8" transform="rotate(-90 160 160)"/></svg>`
  const stats = [['On-time', '100%'], ['Rating', '4.9'], ['Repeat brands', '6']].map(([a, b], i) => `${text(a, { x: 390, y: 128 + i * 74, size: 22, color: p.onSurfaceVariant, theme: th })}${text(b, { x: 390, y: 154 + i * 74, size: 36, weight: 700, font: 'display', theme: th })}`).join('')
  const bar = `<div class="abs" style="left:30px;top:452px;width:${w - 60}px;height:18px;border-radius:9px;background:${p.accentSoft}"><div class="abs" style="left:0;top:0;width:78%;height:18px;border-radius:9px;background:linear-gradient(90deg,${p.accent},${p.lavender})"></div></div>`
  const inner = `${ring}${text('92', { x: 34, y: 120, w: 320, size: 120, weight: 700, font: 'display', align: 'center', theme: th })}${text('Trust score', { x: 34, y: 250, w: 320, size: 26, weight: 600, align: 'center', color: p.onSurfaceVariant, theme: th })}${chip({ label: '★ Top rated', x: 390, y: 40, size: 24, theme: th, active: true })}${stats}${text('Next: Gold tier', { x: 30, y: 400, size: 24, weight: 600, theme: th })}${bar}${text('78% there', { x: w - 230, y: 400, w: 200, size: 22, align: 'right', color: p.onSurfaceVariant, theme: th })}`
  return shell(inner, { ...o, w, h, th })
}

export function postCard(th, o = {}) {
  const p = getTheme(th)
  const w = 720
  const h = 620
  const inner = `${text('New campaign', { x: 30, y: 28, size: 34, weight: 700, font: 'display', theme: th })}${chip({ label: 'Draft', x: w - 150, y: 30, size: 22, theme: th })}${field('Title', 'Summer lip launch', 30, 96, w - 60, th)}${text('Deliverables', { x: 30, y: 240, size: 20, weight: 600, color: p.onSurfaceVariant, theme: th })}${chip({ label: 'Reel', x: 30, y: 274, size: 26, theme: th, active: true })}${chip({ label: 'Story', x: 150, y: 274, size: 26, theme: th })}${chip({ label: 'Barter', x: 280, y: 274, size: 26, theme: th })}${field('Budget', '₹40,000', 30, 352, 400, th)}${okChip('Escrow safe', 460, 392, 22)}${btn('Publish campaign', 'megaphone', 30, 508, w - 60, 84, th, 32)}`
  return shell(inner, { ...o, w, h, th })
}

export function creatorMini(th, o = {}, who = {}) {
  const p = getTheme(th)
  const { name = 'Maya Rose', handle = '@mayarose · 128K', seed = 2, score = '4.9' } = who
  const w = 720
  const h = 200
  const inner = `${avatar({ size: 128, x: 30, y: 36, ring: true, seed, theme: th })}${text(name, { x: 186, y: 34, size: 38, weight: 600, font: 'display', theme: th })}${text(handle, { x: 186, y: 86, size: 24, color: p.onSurfaceVariant, theme: th })}${chip({ label: 'Verified', x: 186, y: 128, size: 20, theme: th, color: '#D7F5E6', style: 'color:#0E7A47' })}${text(`★ ${score}`, { x: w - 190, y: 52, w: 160, size: 44, weight: 700, font: 'display', align: 'right', color: p.primary, theme: th })}${text('Trust score', { x: w - 190, y: 108, w: 160, size: 20, align: 'right', color: p.onSurfaceVariant, theme: th })}`
  return shell(inner, { ...o, w, h, th })
}

export function lockChip(th, o = {}) {
  const p = getTheme(th)
  const w = 520
  const h = 100
  const inner = `${bubble('lock', 18, 16, 68, th)}${text('Contact protected', { x: 104, y: 16, size: 30, weight: 700, theme: th })}${text('Shared after you accept', { x: 104, y: 56, size: 21, color: p.onSurfaceVariant, theme: th })}`
  return shell(inner, { ...o, w, h, th, r: 40 })
}

export function chartCard(th, o = {}) {
  const p = getTheme(th)
  const w = 720
  const h = 620
  const vals = [0.28, 0.4, 0.34, 0.52, 0.46, 0.64, 0.58, 0.8, 1]
  const bw = 52
  const gap = (w - 60 - bw * vals.length) / (vals.length - 1)
  const id = `ch${Math.floor((o.x || 0) + (o.y || 0))}`
  const bars = vals.map((v, i) => `<rect class="bar" x="${f(i * (bw + gap))}" y="${f(220 - v * 220)}" width="${bw}" height="${f(v * 220)}" rx="16" fill="${i === vals.length - 1 ? `url(#${id})` : p.accentSoft}"/>`).join('')
  const chart = `<svg class="abs" style="left:30px;top:244px" width="${w - 60}" height="224" viewBox="0 0 ${w - 60} 224"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="${p.lavender}"/></linearGradient></defs>${bars}</svg>`
  const tiles = [['Likes', '84K'], ['Saves', '12K'], ['Reach', '960K']].map(([a, b], i) => `<div class="abs" style="left:${30 + i * 218}px;top:496px;width:200px;height:96px;border-radius:24px;background:${p.mode === 'light' ? 'rgba(255,217,234,.55)' : 'rgba(90,38,70,.7)'}">${text(b, { x: 0, y: 8, w: 200, size: 38, weight: 700, font: 'display', align: 'center', theme: th })}${text(a, { x: 0, y: 58, w: 200, size: 20, color: p.onSurfaceVariant, align: 'center', theme: th })}</div>`).join('')
  const inner = `${text('Campaign results', { x: 30, y: 28, size: 26, weight: 600, color: p.onSurfaceVariant, theme: th })}${text('<span class="cnt">1.2M</span>', { x: 30, y: 62, size: 112, weight: 700, font: 'display', theme: th })}${text('views', { x: 360, y: 134, size: 30, color: p.onSurfaceVariant, theme: th })}${okChip('+38%', w - 150, 40, 26)}${chart}${tiles}`
  return shell(inner, { ...o, w, h, th })
}

export function notifCard(th, o = {}, title = 'New offer accepted', body = 'Rosé Atelier approved your pitch', ic = 'bell') {
  const p = getTheme(th)
  const w = 560
  const h = 130
  const inner = `${bubble(ic, 22, 29, 72, th)}${text(title, { x: 116, y: 26, size: 28, weight: 700, w: w - 140, theme: th })}${text(body, { x: 116, y: 68, size: 22, color: p.onSurfaceVariant, w: w - 140, theme: th })}`
  return shell(inner, { ...o, w, h, th, r: 34 })
}

export function payChip(th, o = {}) {
  const p = getTheme(th)
  const w = 440
  const h = 104
  const inner = `${bubble('wallet', 18, 16, 72, th, '#17B26A')}${text('₹25,000', { x: 108, y: 14, size: 40, weight: 700, font: 'display', theme: th })}${text('Paid today', { x: 108, y: 64, size: 22, color: p.onSurfaceVariant, theme: th })}`
  return shell(inner, { ...o, w, h, th, r: 44 })
}

export function creatorBadge(th, o = {}) {
  const p = getTheme(th)
  const w = 360
  const h = 450
  const cols = [['128K', 'Followers'], ['6.4%', 'Engage'], ['4.9', 'Rating']].map(([a, b], i) => `<div class="abs" style="left:${12 + i * 112}px;top:340px;width:112px;text-align:center">${text(a, { size: 30, weight: 700, font: 'display', align: 'center', theme: th })}${text(b, { size: 17, color: p.onSurfaceVariant, align: 'center', theme: th })}</div>`).join('')
  const inner = `<div class="abs" style="left:0;top:0;width:${w}px;height:170px;background:linear-gradient(160deg,${p.accentSoft},${p.lavender}77)"></div>${avatar({ size: 150, x: w / 2 - 75, y: 95, ring: true, seed: 3, theme: th })}${text('Maya Rose', { x: 0, y: 262, w, size: 36, weight: 600, font: 'display', align: 'center', theme: th })}${chip({ label: 'Trust 92 · Verified', x: 56, y: 304, size: 18, theme: th, active: true })}${cols}`
  return shell(inner, { ...o, w, h, th })
}

export function logoBadge(markSvg, size, o = {}) {
  return `<div class="abs ${o.cls || ''}" style="left:${f(o.x)}px;top:${f(o.y)}px;width:${size}px;height:${size}px;filter:drop-shadow(0 18px 26px rgba(214,39,127,.35));${o.style || ''}">${markSvg}</div>`
}

export const slideSpecs = {
  creator_1: {
    hl: 'Apply in<br>a <em>tap</em>',
    fl: 'your next collab awaits',
    card: applyCard,
    cw: 720,
    ch: 560,
    sat: [{ dx: 330, dy: -64, make: (th, x, y, s, cls) => creditsChip(th, { x, y, s, cls, style: 'rotate:4deg' }) }],
    orns: [['bow', -90, -30, 190, '#FFFFFF', -14], ['heart', 760, 400, 150, '#FF4D9D', 12], ['sparkle4', 700, -90, 100, '#F2C46D', 0], ['pearl', -40, 520, 90, '#FFFFFF', 0], ['star5', 640, 590, 90, '#F2C46D', 10]]
  },
  creator_2: {
    hl: 'Get paid<br><em>on time</em>',
    fl: 'every single time',
    card: payoutCard,
    cw: 720,
    ch: 540,
    sat: [{ dx: -50, dy: 495, make: (th, x, y, s, cls) => payChip(th, { x, y, s, cls, style: 'rotate:-4deg' }) }],
    orns: [['coin', -70, 40, 160, '#F2C46D', -12], ['coin', 790, 120, 120, '#F2C46D', 18], ['heart', 770, 470, 130, '#FF8DC2', 10], ['sparkle4', 40, -80, 100, '#FFFFFF', 0], ['bow', 700, 600, 150, '#FF4D9D', 14]]
  },
  creator_3: {
    hl: 'Grow with<br><em>trust</em>',
    fl: 'be the one brands rebook',
    card: scoreCard,
    cw: 720,
    ch: 540,
    sat: [{ dx: 290, dy: -100, make: (th, x, y, s, cls) => notifCard(th, { x, y, s, cls, style: 'rotate:3deg' }, 'Gold tier unlocked', 'Brands can now fast-track you', 'trophy') }],
    orns: [['crown', -60, -40, 170, '#F2C46D', -16], ['star5', 780, 480, 130, '#F2C46D', 12], ['heart', -50, 480, 130, '#FF4D9D', -10], ['sparkle4', 700, 620, 100, '#FFFFFF', 0], ['pearl', 770, -60, 90, '#FFFFFF', 0]]
  },
  brand_1: {
    hl: 'Post a<br><em>campaign</em>',
    fl: 'set it up in minutes',
    card: postCard,
    cw: 720,
    ch: 620,
    sat: [{ dx: 290, dy: -100, make: (th, x, y, s, cls) => notifCard(th, { x, y, s, cls, style: 'rotate:3deg' }, '12 creators applied', 'Review matches today', 'users') }],
    orns: [['sparkle4', -50, -70, 100, '#F2C46D', 0], ['heart', -60, 520, 140, '#FF4D9D', -12], ['bow', 760, 620, 160, '#FF8DC2', 14], ['pearl', 790, 360, 90, '#FFFFFF', 0], ['star5', 30, 700, 90, '#F2C46D', 0]]
  },
  brand_2: {
    hl: 'Review <em>verified</em><br>creators',
    fl: 'safe, protected contacts',
    card: (th, o) => creatorMini(th, o, { name: 'Maya Rose', handle: '@mayarose · 128K', seed: 2, score: '4.9' }),
    cw: 720,
    ch: 200,
    stack: [
      (th, x, y, s, cls) => creatorMini(th, { x, y, s, cls, style: 'rotate:2deg' }, { name: 'Aanya Kapoor', handle: '@aanyakapoor · 86K', seed: 5, score: '4.8' }),
      (th, x, y, s, cls) => lockChip(th, { x, y, s, cls, style: 'rotate:-2deg' })
    ],
    orns: [['heart', -70, -50, 140, '#FF4D9D', -12], ['sparkle4', 790, -40, 100, '#F2C46D', 0], ['bow', 790, 470, 150, '#FF8DC2', 14], ['pearl', -40, 520, 90, '#FFFFFF', 0]]
  },
  brand_3: {
    hl: 'Track<br><em>every</em> post',
    fl: 'results you can see',
    card: chartCard,
    cw: 720,
    ch: 620,
    sat: [{ dx: -60, dy: 590, make: (th, x, y, s, cls) => notifCard(th, { x, y, s, cls, style: 'rotate:-3deg' }, 'Post went live', '@mayarose · Reel · 42K views', 'eye') }],
    orns: [['sparkle4', -50, -70, 110, '#F2C46D', 0], ['heart', 780, -30, 140, '#FF4D9D', 14], ['star5', 790, 560, 110, '#F2C46D', 10], ['pearl', -60, 300, 80, '#FFFFFF', 0], ['bow', 740, 690, 140, '#FF8DC2', -10]]
  }
}

export function slideStage(key, th, { x, y, s = 1, tag = '' } = {}) {
  const sp = slideSpecs[key]
  const parts = []
  const els = []
  if (sp.stack) {
    const first = sp.card(th, { x, y, s, cls: `st ${tag}`, style: 'rotate:-2deg' })
    const second = sp.stack[0](th, x + 20 * s, y + 230 * s, s, `st ${tag}`)
    const third = sp.stack[1](th, x + 100 * s, y + 470 * s, s, `st ${tag}`)
    parts.push(first, second, third)
  } else {
    parts.push(sp.card(th, { x, y, s, cls: `st ${tag}` }))
    sp.sat.forEach(a => parts.push(a.make(th, x + a.dx * s, y + a.dy * s, s, `st sat ${tag}`)))
  }
  sp.orns.forEach(([n, dx, dy, size, col, rot], i) => els.push(orn(n, { x: x + dx * s + size * s * 0.5, y: y + dy * s + size * s * 0.5, size: size * s, color: col, rot, seed: i + 3, cls: `on ${tag}`, fl: { amp: 10, k: 1, ph: i * 0.2, tilt: 3 } })))
  return els.join('') + parts.join('')
}

export function helperScript() {
  const fn = function () {
    window.CX = {
      ambient(VP, tl, ctx) {
        const D = ctx.duration
        const per = k => D / (k === 4 ? 4 : k === 2 ? 2 : 1)
        const num = (el, n, d) => {
          const v = parseFloat(getComputedStyle(el).getPropertyValue(n))
          return Number.isNaN(v) ? d : v
        }
        document.querySelectorAll('.fl').forEach(el => {
          VP.floatLoop(tl, el, { amp: num(el, '--amp', 12), period: per(num(el, '--k', 1)), phase: num(el, '--ph', 0), tilt: num(el, '--tilt', 2) })
        })
        document.querySelectorAll('.tw').forEach((el, i) => VP.twinkle(tl, el, { period: per(i % 2 ? 2 : 1), phase: (i * 0.23) % 1, min: 0.5, scaleMin: 0.8 }))
        document.querySelectorAll('.glit').forEach((el, i) => VP.twinkle(tl, el, { period: per(i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 4), phase: (i * 0.37) % 1, min: 0.1, scaleMin: 0.4, inner: false }))
        document.querySelectorAll('.bokeh').forEach((el, i) => VP.orbit(tl, el, { rx: 30 + (i % 3) * 18, ry: 36, period: per(1), phase: (i * 0.21) % 1 }))
        document.querySelectorAll('.spin').forEach(el => tl.add(el.firstElementChild, [{ rotate: '0deg' }, { rotate: '360deg' }], { dur: D, iterations: Infinity, easing: 'linear' }))
        document.querySelectorAll('.sweep').forEach(el => {
          const w = el.offsetWidth
          const bar = document.createElement('div')
          bar.style.cssText = `position:absolute;top:-20%;bottom:-20%;left:0;width:${w * 0.28}px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.5),transparent);transform:skewX(-18deg);mix-blend-mode:soft-light`
          el.appendChild(bar)
          tl.add(bar, [{ translate: `${-w * 0.3}px 0` }, { translate: `${w * 1.05}px 0` }], { dur: D, iterations: Infinity, easing: 'linear' })
        })
      },
      enter(VP, tl, el, kind, at, dur) {
        const c = VP.css
        if (kind === 'wipe') tl.add(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { at, dur, easing: c.inOut })
        else if (kind === 'circle') tl.add(el, [{ clipPath: 'circle(0% at 50% 55%)' }, { clipPath: 'circle(95% at 50% 55%)' }], { at, dur, easing: c.inOut })
        else if (kind === 'up') tl.add(el, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { at, dur, easing: c.inOut })
        else if (kind === 'pop') tl.add(el, [{ scale: 0.82, translate: '0 40px' }, { scale: 1, translate: '0 0' }], { at, dur, easing: c.back })
        tl.add(el, [{ opacity: 0 }, { opacity: 1 }], { at, dur: Math.min(dur, 0.35), easing: c.soft })
      },
      leave(VP, tl, el, at, dur) {
        tl.add(el, [{ opacity: 1, scale: 1, translate: '0 0' }, { opacity: 0, scale: 0.96, translate: '0 -50px' }], { at, dur, easing: VP.css.in, fill: 'forwards' })
      }
    }
  }
  return `<script>(${fn.toString()})()</script>`
}

let gid = 0
const svgBox = (x, y, w, h, vb, inner, extra = '') => `<svg class="abs" style="left:${f(x)}px;top:${f(y)}px;${extra}" width="${f(w)}" height="${f(h)}" viewBox="${vb}" overflow="visible">${inner}</svg>`

export function phoneIllus(th, { x, y, w, rot = 0, cls = '', style = '', screen = '' }) {
  const p = getTheme(th)
  const h = w * 2.0
  const sw = w - 24
  const sc = `<div class="abs" style="left:12px;top:12px;width:${sw}px;height:${h - 24}px;border-radius:${w * 0.13}px;overflow:hidden;background:linear-gradient(180deg,${p.mode === 'light' ? '#FFE3F0' : '#3A1F44'},${p.mode === 'light' ? '#F1E6FF' : '#24143A'})">${screen}<div class="abs" style="left:${sw / 2 - 30}px;top:10px;width:60px;height:16px;border-radius:8px;background:#2B0F20"></div></div>`
  return `<div class="abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(w)}px;height:${f(h)}px;rotate:${rot}deg;${style}"><div class="abs" style="inset:0;border-radius:${w * 0.17}px;background:linear-gradient(145deg,#FFFFFF,#F4C2DB);box-shadow:0 30px 50px rgba(214,39,127,.28),inset 0 3px 0 rgba(255,255,255,.9)"></div>${sc}</div>`
}

export function ringLight(th, { x, y, r, cls = '', style = '' }) {
  const id = `rl${gid++}`
  const W = r * 2.6
  const H = r * 4.6
  const cx = W / 2
  const cy = r * 1.2
  const inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.5" stop-color="#FFE3F0"/><stop offset="1" stop-color="#FF9CC8"/></linearGradient><radialGradient id="${id}g"><stop offset="0.6" stop-color="rgba(255,255,255,0)"/><stop offset="0.8" stop-color="rgba(255,200,230,.6)"/><stop offset="1" stop-color="rgba(255,200,230,0)"/></radialGradient></defs><circle cx="${cx}" cy="${cy}" r="${r * 1.25}" fill="url(#${id}g)"/><path d="M${cx} ${cy + r} L${cx} ${H - r * 0.9}" stroke="#7E5C70" stroke-width="${r * 0.07}" stroke-linecap="round"/><path d="M${cx} ${H - r * 0.9} L${cx - r * 0.7} ${H - r * 0.05} M${cx} ${H - r * 0.9} L${cx + r * 0.7} ${H - r * 0.05} M${cx} ${H - r * 0.9} L${cx} ${H - r * 0.02}" stroke="#7E5C70" stroke-width="${r * 0.07}" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${r * 0.22}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.89}" fill="none" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="${r * 0.03}"/><rect x="${cx - r * 0.2}" y="${cy - r * 0.34}" width="${r * 0.4}" height="${r * 0.68}" rx="${r * 0.09}" fill="#3A0F2E"/><circle cx="${cx}" cy="${cy - r * 0.1}" r="${r * 0.08}" fill="${logo.magenta}"/>`
  return svgBox(x, y, W, H, `0 0 ${W} ${H}`, inner, style) .replace('class="abs"', `class="abs ${cls}"`)
}

export function cameraIllus(th, { x, y, w, rot = 0, cls = '', style = '' }) {
  const id = `cm${gid++}`
  const h = w * 0.72
  const inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8DC2"/><stop offset="1" stop-color="#D6277F"/></linearGradient><radialGradient id="${id}l" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#E3D5FF"/><stop offset="0.5" stop-color="#7B5BD6"/><stop offset="1" stop-color="#2B1A5A"/></radialGradient><filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="10" flood-color="#D6277F" flood-opacity=".35"/></filter></defs><g filter="url(#${id}s)"><rect x="${w * 0.3}" y="0" width="${w * 0.28}" height="${h * 0.2}" rx="${w * 0.05}" fill="url(#${id})"/><rect x="0" y="${h * 0.1}" width="${w}" height="${h * 0.9}" rx="${w * 0.12}" fill="url(#${id})"/></g><rect x="${w * 0.05}" y="${h * 0.22}" width="${w * 0.9}" height="${h * 0.1}" rx="${w * 0.04}" fill="#fff" fill-opacity=".25"/><circle cx="${w * 0.5}" cy="${h * 0.58}" r="${h * 0.3}" fill="#fff"/><circle cx="${w * 0.5}" cy="${h * 0.58}" r="${h * 0.25}" fill="url(#${id}l)"/><circle cx="${w * 0.42}" cy="${h * 0.5}" r="${h * 0.06}" fill="#fff" fill-opacity=".9"/><circle cx="${w * 0.84}" cy="${h * 0.3}" r="${h * 0.05}" fill="#F2C46D"/>`
  return svgBox(x, y, w, h, `0 0 ${w} ${h}`, inner, `rotate:${rot}deg;${style}`).replace('class="abs"', `class="abs ${cls}"`)
}

export function storefront(th, { x, y, w, cls = '', style = '' }) {
  const id = `sf${gid++}`
  const h = w * 0.86
  const sc = 10
  const scallops = Array.from({ length: sc }, (_, i) => `<path d="M${(i * w) / sc} ${h * 0.3} h${w / sc} v${h * 0.04} a${w / sc / 2} ${w / sc / 2} 0 0 1 ${-w / sc} 0 z" fill="${i % 2 ? '#FFFFFF' : '#FF4D9D'}"/>`).join('')
  const stripes = Array.from({ length: sc }, (_, i) => `<rect x="${(i * w) / sc}" y="${h * 0.14}" width="${w / sc}" height="${h * 0.16}" fill="${i % 2 ? '#FFFFFF' : '#FF4D9D'}"/>`).join('')
  const inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFE3F0"/></linearGradient><filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="12" flood-color="#D6277F" flood-opacity=".3"/></filter></defs><g filter="url(#${id}s)"><rect x="${w * 0.04}" y="${h * 0.3}" width="${w * 0.92}" height="${h * 0.7}" rx="${w * 0.03}" fill="url(#${id})"/><path d="M${w * 0.04} ${h * 0.14} L${w * 0.14} 0 H${w * 0.86} L${w * 0.96} ${h * 0.14} z" fill="#FF8DC2"/>${stripes}${scallops}</g><rect x="${w * 0.1}" y="${h * 0.5}" width="${w * 0.36}" height="${h * 0.3}" rx="${w * 0.025}" fill="#E3D5FF"/><rect x="${w * 0.12}" y="${h * 0.52}" width="${w * 0.12}" height="${h * 0.26}" rx="${w * 0.02}" fill="#fff" fill-opacity=".55"/><rect x="${w * 0.56}" y="${h * 0.5}" width="${w * 0.3}" height="${h * 0.5}" rx="${w * 0.03}" fill="#D6277F"/><circle cx="${w * 0.8}" cy="${h * 0.76}" r="${w * 0.015}" fill="#F2C46D"/><path d="M${w * 0.5} ${h * 0.44} c-${w * 0.05} -${w * 0.04} -${w * 0.09} -${w * 0.09} ${w * 0.0} -${w * 0.08} c${w * 0.09} -${w * 0.01} ${w * 0.05} ${w * 0.04} 0 ${w * 0.08} z" fill="#FF4D9D" transform="translate(${w * 0.0} ${-h * 0.0})"/>`
  return svgBox(x, y, w, h, `0 0 ${w} ${h}`, inner, style).replace('class="abs"', `class="abs ${cls}"`)
}

export function shoppingBag(th, { x, y, w, cls = '', style = '' }) {
  const id = `sb${gid++}`
  const h = w * 1.15
  const inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8DC2"/><stop offset="1" stop-color="#D6277F"/></linearGradient><filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="10" flood-color="#D6277F" flood-opacity=".35"/></filter></defs><path d="M${w * 0.3} ${h * 0.3} V${h * 0.18} a${w * 0.2} ${w * 0.2} 0 0 1 ${w * 0.4} 0 V${h * 0.3}" fill="none" stroke="#B3195F" stroke-width="${w * 0.04}" stroke-linecap="round"/><path d="M${w * 0.06} ${h * 0.28} H${w * 0.94} L${w * 0.88} ${h * 0.98} H${w * 0.12} z" fill="url(#${id})" filter="url(#${id}s)"/><path d="M${w * 0.1} ${h * 0.34} H${w * 0.9}" stroke="#fff" stroke-opacity=".35" stroke-width="${w * 0.02}"/><path d="M${w * 0.5} ${h * 0.82} c-${w * 0.2} -${w * 0.14} -${w * 0.24} -${w * 0.3} -${w * 0.1} -${w * 0.36} c${w * 0.06} -${w * 0.02} ${w * 0.1} ${w * 0.02} ${w * 0.1} ${w * 0.06} c0 -${w * 0.04} ${w * 0.04} -${w * 0.08} ${w * 0.1} -${w * 0.06} c${w * 0.14} ${w * 0.06} ${w * 0.1} ${w * 0.22} -${w * 0.1} ${w * 0.36} z" fill="#fff" fill-opacity=".92"/>`
  return svgBox(x, y, w, h, `0 0 ${w} ${h}`, inner, style).replace('class="abs"', `class="abs ${cls}"`)
}

export function megaphoneIllus(th, { x, y, w, rot = 0, cls = '', style = '' }) {
  const id = `mp${gid++}`
  const h = w * 0.8
  const inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB3D1"/><stop offset="1" stop-color="#FF4D9D"/></linearGradient><filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="12" stdDeviation="9" flood-color="#D6277F" flood-opacity=".35"/></filter></defs><g filter="url(#${id}s)"><path d="M${w * 0.05} ${h * 0.38} L${w * 0.62} ${h * 0.08} V${h * 0.82} L${w * 0.05} ${h * 0.56} z" fill="url(#${id})"/><rect x="${w * 0.02}" y="${h * 0.34}" width="${w * 0.2}" height="${h * 0.26}" rx="${w * 0.05}" fill="#D6277F"/><ellipse cx="${w * 0.62}" cy="${h * 0.45}" rx="${w * 0.07}" ry="${h * 0.37}" fill="#FFF1F7"/><path d="M${w * 0.14} ${h * 0.58} l${w * 0.07} ${h * 0.32} h${w * 0.1} l-${w * 0.04} -${h * 0.26}" fill="#B3195F"/></g><path d="M${w * 0.82} ${h * 0.2} q${w * 0.1} ${h * 0.25} 0 ${h * 0.5} M${w * 0.9} ${h * 0.12} q${w * 0.16} ${h * 0.33} 0 ${h * 0.66}" fill="none" stroke="#F2C46D" stroke-width="${w * 0.03}" stroke-linecap="round"/>`
  return svgBox(x, y, w, h, `0 0 ${w} ${h}`, inner, `rotate:${rot}deg;${style}`).replace('class="abs"', `class="abs ${cls}"`)
}
