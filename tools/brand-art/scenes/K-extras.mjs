import { LC, doc, backdrop, lkAt, text, chip, accentLine, getTheme, ornamentEl, gradientText, glassCard, icon, phone, mk, mkAt, wmAt, bgGradientCss } from '../lib/ext-K.mjs'

function appIcon(size, x, y, extra = '') {
  return `<div class="abs" style="left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:${size * 0.224}px;background:${LC.background};overflow:hidden;box-shadow:0 ${size * 0.08}px ${size * 0.2}px rgba(142,21,89,.4);${extra}"><div class="abs" style="left:${-size * 0.05}px;top:${-size * 0.05}px;width:${size * 1.1}px;height:${size * 1.1}px">${mk('colour', size * 1.1)}</div></div>`
}

function faviconSheet() {
  const W = 1200
  const H = 420
  const sizes = [16, 32, 48, 64, 128, 180]
  let out = `<div class="abs" style="left:0;top:0;width:${W / 2}px;height:${H}px;background:#FFF8FB"></div><div class="abs" style="left:${W / 2}px;top:0;width:${W / 2}px;height:${H}px;background:#1B0D26"></div>`
  const place = (x0, theme) => {
    let x = x0 + 40
    const p = getTheme(theme)
    sizes.forEach(s => {
      out += `<div class="abs" style="left:${x}px;top:${H / 2 - s / 2 - 20}px;width:${s}px;height:${s}px">${mk('colour', s)}</div>`
      out += text(`${s}`, { x: x - 10, y: H / 2 + 120, w: s + 20, size: 22, weight: 600, color: p.onSurfaceVariant, align: 'center', theme })
      x += s + 44 - (s > 100 ? 14 : 0)
    })
  }
  place(0, 'light')
  place(W / 2, 'dark')
  return { W, H, body: out + text('favicon sizes in px', { x: 40, y: 24, size: 26, weight: 700, color: '#7E5C70' }) + text('favicon sizes in px', { x: W / 2 + 40, y: 24, size: 26, weight: 700, color: '#C9A9BB' }) }
}

function homeScreen(theme, W) {
  const p = getTheme(theme)
  const vw = 900
  const vh = 1900
  const names = [['camera', 'Camera'], ['message', 'Messages'], ['map-pin', 'Maps'], ['calendar', 'Calendar'], ['image', 'Photos'], ['mail', 'Mail'], ['clock', 'Clock'], ['heart', 'Health'], ['bag', 'Shop'], ['gift', 'Offers'], ['play', 'Videos'], ['file', 'Files']]
  const cols = ['#FFB3D1', '#E3D5FF', '#FFE3A8', '#FFD0E4']
  let g = `<div class="abs" style="inset:0;background:${bgGradientCss(p)}"></div>`
  const cell = 200
  let k = 0
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
    const x = 50 + c * 200 + 0
    const y = 260 + r * 300
    if (r === 1 && c === 1) {
      g += appIcon(150, x, y) + text('Velvet Pitch', { x: x - 30, y: y + 164, w: 210, size: 26, weight: 600, align: 'center', color: p.onSurface, fit: true, theme })
      continue
    }
    const [ic, label] = names[k++ % names.length]
    g += `<div class="abs" style="left:${x}px;top:${y}px;width:150px;height:150px;border-radius:34px;background:${cols[(r + c) % 4]};display:flex;align-items:center;justify-content:center;opacity:${theme === 'dark' ? 0.85 : 1}">${icon(ic, { size: 76, color: p.ink === '#FFE9F3' ? '#3A0F2E' : '#FFFFFF', stroke: 1.9, solid: true })}</div>${text(label, { x: x - 30, y: y + 164, w: 210, size: 26, weight: 600, align: 'center', color: p.onSurface, theme })}`
  }
  g += `<div class="abs" style="left:40px;top:1700px;width:820px;height:150px;border-radius:50px;background:${theme === 'dark' ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.55)'}"></div>`
  g += text('9:41', { x: 70, y: 38, size: 40, weight: 700, theme }) + text('Friday 25', { x: 60, y: 120, w: 780, size: 44, weight: 600, align: 'center', color: p.onSurfaceVariant, theme })
  return phone({ x: 0, y: 0, w: W, vw, vh, theme, inner: g }).html
}

function homeMock() {
  const W = 1600
  const H = 1000
  const theme = 'light'
  const p = getTheme(theme)
  const pw = 360
  const body = backdrop({ theme, width: W, height: H, glitter: 30, bokeh: 5, seed: 9 })
  const l = `<div class="abs" style="left:110px;top:80px;width:${pw}px">${homeScreen('light', pw)}</div><div class="abs" style="left:${W - 110 - pw}px;top:80px;width:${pw}px">${homeScreen('dark', pw)}</div>`
  const centre = appIcon(300, W / 2 - 150, 250) + accentLine({ line: 'Your new', accent: 'favourite', x: W / 2 - 300, y: 570, w: 600, size: 54, theme }).html
  return { W, H, body: body + l + centre }
}

function swatch(x, y, w, h, name, hex, use, light = false) {
  const border = ['#FFFFFF', '#FFF8FB', '#FFDDEB'].includes(hex) ? 'box-shadow:inset 0 0 0 3px #F3D3E3;' : ''
  const fg = ['#FFFFFF', '#FFF8FB', '#FFDDEB', LC.star, '#F2C46D', '#B79CFF'].includes(hex) ? '#3A0F2E' : '#FFFFFF'
  return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:44px;background:${hex};${border}">${text(name, { x: 36, y: h - 150, size: 44, weight: 700, font: 'display', color: fg })}${text(hex, { x: 36, y: h - 92, size: 36, weight: 600, color: fg })}${text(use, { x: 36, y: h - 52, size: 26, weight: 500, color: fg, style: 'opacity:.8' })}</div>`
}

function guide1() {
  const W = 2480
  const H = 3508
  const theme = 'light'
  const p = getTheme(theme)
  let b = backdrop({ theme, width: W, height: H, glitter: 40, bokeh: 4, seed: 51, glow: true })
  b += lkAt('horizontal', 'colour', theme, { x: 160, y: 170, w: 1100 }).html
  b += text('Brand guidelines', { font: 'display', size: 150, weight: 700, color: p.ink, x: 160, y: 470, w: 2000, theme })
  b += text('Page 1 of 2: colour and type', { size: 48, weight: 600, color: p.onSurfaceVariant, x: 160, y: 680, theme })
  b += ornamentEl('heart', { x: 2200, y: 330, size: 280, color: '#FF4D9D', clay: true, seed: 2, rot: 10 }) + ornamentEl('sparkle4', { x: 1940, y: 190, size: 130, color: '#F2C46D', clay: true, seed: 3 })
  b += text('Colour', { font: 'display', size: 100, weight: 700, color: p.ink, x: 160, y: 800, theme })
  const sw = [['Logo berry', LC.background, 'Logo disc, primary'], ['White', LC.glyph, 'Logo V'], ['Star gold', LC.star, 'Logo star'], ['Rose', LC.wordmark.light[1], 'Title gradient end'], ['Pink', '#FF4D9D', 'Accent'], ['Plum', '#3A0F2E', 'Ink'], ['Pearl', '#FFF8FB', 'Surface'], ['Blush', '#FFDDEB', 'Background'], ['Lavender', '#B79CFF', 'Secondary'], ['Gold', '#F2C46D', 'Highlight'], ['Night', '#2B0E24', 'Dark background'], ['Midnight', '#140B2A', 'Dark gradient end']]
  const cw = (W - 320 - 3 * 40) / 4
  sw.forEach((s, i) => { b += swatch(160 + (i % 4) * (cw + 40), 960 + Math.floor(i / 4) * 360, cw, 320, s[0], s[1], s[2]) })
  const gr = [['Title gradient, light', `linear-gradient(90deg,${LC.wordmark.light[0]},${LC.wordmark.light[1]})`, `${LC.wordmark.light[0]} to ${LC.wordmark.light[1]}`], ['Title gradient, dark', `linear-gradient(90deg,${LC.wordmark.dark[0]},${LC.wordmark.dark[1]})`, `${LC.wordmark.dark[0]} to ${LC.wordmark.dark[1]}`], ['Background, light', 'linear-gradient(180deg,#FFB3D1,#FFDDEB,#EFE2FF)', '#FFB3D1 #FFDDEB #EFE2FF'], ['Background, dark', 'linear-gradient(180deg,#2B0E24,#1B0D26,#140B2A)', '#2B0E24 #1B0D26 #140B2A']]
  gr.forEach((g, i) => { b += `<div class="abs" style="left:${160 + i * (cw + 40)}px;top:2060px;width:${cw}px;height:150px;border-radius:44px;background:${g[1]}"></div>` + text(g[0], { x: 160 + i * (cw + 40) + 8, y: 2226, size: 34, weight: 700, color: p.ink, w: cw, fit: true }) + text(g[2], { x: 160 + i * (cw + 40) + 8, y: 2272, size: 28, weight: 500, color: p.onSurfaceVariant, w: cw, fit: true }) })
  b += text('Type', { font: 'display', size: 100, weight: 700, color: p.ink, x: 160, y: 2380, theme })
  const tw = (W - 320 - 2 * 40) / 3
  const cards = [
    glassCard({ x: 160, y: 2540, w: tw, h: 820, r: 60, theme, inner: text('Great Vibes', { size: 40, weight: 700, color: p.onSurfaceVariant, x: 44, y: 40 }) + gradientText('Velvet Pitch', { size: 190, theme, x: 0, y: 170, w: tw, style: 'padding:.1em 0' }) + text('Logo and brand title only. Never body or UI text.', { size: 38, color: p.onSurfaceVariant, x: 44, y: 520, w: tw - 88, lh: 1.3 }) + text('Aa Bb Cc', { font: 'script', size: 110, color: p.accent, x: 44, y: 640 }) }),
    glassCard({ x: 160 + tw + 40, y: 2540, w: tw, h: 820, r: 60, theme, inner: text('Fraunces 600', { size: 40, weight: 700, color: p.onSurfaceVariant, x: 44, y: 40 }) + text('Soft serif headings', { font: 'display', size: 100, weight: 600, color: p.ink, x: 44, y: 150, w: tw - 88, lh: 1.1 }) + text('with an <span style="color:' + p.accent + '">italic</span> accent', { font: 'display', size: 80, weight: 600, italic: true, color: p.ink, x: 44, y: 400, w: tw - 88, lh: 1.15 }) + text('Aa 0123456789', { font: 'display', size: 60, color: p.onSurfaceVariant, x: 44, y: 680 }) }),
    glassCard({ x: 160 + 2 * (tw + 40), y: 2540, w: tw, h: 820, r: 60, theme, inner: text('Figtree 500 / 700', { size: 40, weight: 700, color: p.onSurfaceVariant, x: 44, y: 40 }) + text('Body and interface text stay clean, friendly and highly legible at small sizes.', { size: 56, weight: 500, color: p.ink, x: 44, y: 150, w: tw - 88, lh: 1.3 }) + text('Buttons and labels', { size: 56, weight: 700, color: p.primary, x: 44, y: 560 }) + text('Aa 0123456789', { size: 60, weight: 500, color: p.onSurfaceVariant, x: 44, y: 680 }) })
  ]
  return { W, H, body: b + cards.join('') }
}

function tile(x, y, w, h, bg, inner, label, bad = false, border = false) {
  const p = getTheme('light')
  const mark = bad ? `<div class="abs" style="right:24px;top:24px;width:80px;height:80px;border-radius:50%;background:#F43F5E;display:flex;align-items:center;justify-content:center;z-index:3">${icon('x', { size: 50, color: '#fff', stroke: 3.4 })}</div>` : `<div class="abs" style="right:24px;top:24px;width:80px;height:80px;border-radius:50%;background:#17B26A;display:flex;align-items:center;justify-content:center;z-index:3">${icon('check', { size: 50, color: '#fff', stroke: 3.4 })}</div>`
  return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:44px;background:${bg};overflow:hidden;${border ? 'box-shadow:inset 0 0 0 3px #F3D3E3;' : ''}">${inner}${mark}</div>` + text(label, { x, y: y + h + 18, w, size: 34, weight: 600, color: p.ink })
}

function guide2() {
  const W = 2480
  const H = 3508
  const theme = 'light'
  const p = getTheme(theme)
  let b = `<div class="abs" style="inset:0;background:#FFF8FB"></div>` + backdrop({ theme, width: W, height: H, glitter: 30, bokeh: 3, seed: 53, gradient: false })
  b += text('Lockups', { font: 'display', size: 120, weight: 700, color: p.ink, x: 160, y: 150, theme }) + text('Page 2 of 2: logo use', { size: 48, weight: 600, color: p.onSurfaceVariant, x: 160, y: 300, theme })
  const cw = (W - 320 - 40) / 2
  const ch = 520
  const place = (kind, ink, th, bx, by, w, h, bg, lw) => {
    const l = lkAt(kind, ink, th, kind === 'stacked' ? { x: bx + w / 2, y: by + (h - lw * 0.0) / 2, h: lw, cx: true } : { x: bx + w / 2, y: by + h / 2 - lw / 8, w: lw, cx: true })
    return `<div class="abs" style="left:${bx}px;top:${by}px;width:${w}px;height:${h}px;border-radius:44px;background:${bg};overflow:hidden"></div>` + l.html
  }
  const a = lkAt('horizontal', 'colour', 'light', { x: 160 + cw / 2, y: 0, w: 900, cx: true })
  const rows = [
    [160, 420, '#FFDDEB', lkAt('horizontal', 'colour', 'light', { x: 160 + cw / 2, y: 420 + ch / 2 - 110, w: 900, cx: true }).html],
    [160 + cw + 40, 420, '#1B0D26', lkAt('horizontal', 'colour', 'dark', { x: 160 + cw + 40 + cw / 2, y: 420 + ch / 2 - 110, w: 900, cx: true }).html],
    [160, 420 + ch + 40, '#D6277F', lkAt('horizontal', 'white', 'light', { x: 160 + cw / 2, y: 420 + ch + 40 + ch / 2 - 110, w: 900, cx: true }).html],
    [160 + cw + 40, 420 + ch + 40, '#FFF8FB', lkAt('horizontal', 'plum', 'light', { x: 160 + cw + 40 + cw / 2, y: 420 + ch + 40 + ch / 2 - 110, w: 900, cx: true }).html]
  ]
  const labels = ['Colour on light', 'Colour (dark gradient) on dark', 'White on pink', 'Plum on pale']
  rows.forEach((r, i) => { b += `<div class="abs" style="left:${r[0]}px;top:${r[1]}px;width:${cw}px;height:${ch}px;border-radius:44px;background:${r[2]};${r[2] === '#FFF8FB' ? 'box-shadow:inset 0 0 0 3px #F3D3E3;' : ''}"></div>` + r[3] + text(labels[i], { x: r[0] + 36, y: r[1] + ch - 70, size: 34, weight: 600, color: ['#1B0D26', '#D6277F'].includes(r[2]) ? '#FFFFFF' : p.ink }) })
  const sy = 420 + 2 * ch + 120
  b += text('Clear space and minimum size', { font: 'display', size: 90, weight: 700, color: p.ink, x: 160, y: sy, theme })
  const st = lkAt('stacked', 'colour', 'light', { x: 160 + 330 + 160, y: sy + 330, h: 520, cx: true })
  const m = 90
  b += `<div class="abs" style="left:${160 + 330 + 160 - st.w / 2 - m}px;top:${sy + 330 - m}px;width:${st.w + 2 * m}px;height:${st.h + 2 * m}px;border:5px dashed #D6277F;border-radius:30px"></div>` + st.html
  b += text('Keep clear space on every side equal to the height of the V in the title. No text, edges or ornaments inside it.', { size: 44, weight: 500, color: p.ink, x: 160 + 800, y: sy + 330, w: 1150, lh: 1.35 })
  const ms = [[(x, y) => mkAt('colour', 48, x + 24, y + 24), 'Mark: 24 px minimum'], [(x, y) => lkAt('horizontal', 'colour', 'light', { x, y, w: 160 }).html, 'Horizontal: 160 px'], [(x, y) => wmAt('single', 'gradient', 'light', { x, y, w: 120, cx: false }).html, 'Single line: 120 px']]
  ms.forEach((s, i) => { b += s[0](160 + 800 + i * 400, sy + 640) + text(s[1], { x: 160 + 800 + i * 400, y: sy + 720, size: 32, weight: 600, color: p.onSurfaceVariant }) })
  const dy = sy + 1000
  b += text('Do and do not', { font: 'display', size: 90, weight: 700, color: p.ink, x: 160, y: dy, theme })
  const w4 = (W - 320 - 3 * 36) / 4
  const hh = 400
  const lg = (extra, th = 'light', ink = 'colour') => { const l = lkAt('horizontal', ink, th, { x: 0, y: 0, w: w4 * 0.78 }); return `<div class="abs" style="left:${w4 * 0.11}px;top:${hh / 2 - l.h / 2}px;width:${l.w}px;height:${l.h}px;${extra}">${l.html.replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '')}</div>` }
  const tiles = [
    ['#FFDDEB', lg(''), 'Scale proportionally', false],
    ['#D6277F', lg('', 'light', 'white'), 'White on pink', false],
    ['#FFDDEB', lg('filter:hue-rotate(150deg)'), 'Do not recolour', true],
    ['#FFDDEB', lg('transform:scaleX(1.35) scaleY(.8)'), 'Do not stretch', true],
    ['#FFDDEB', lg('filter:drop-shadow(14px 14px 0 #3A0F2E)'), 'No shadows or outlines', true],
    ['#FFDDEB', lg('transform:rotate(-12deg)'), 'Do not rotate', true],
    [LC.background, lg(''), 'Colour on logo berry', true],
    ['#FFF8FB', lg('', 'light', 'plum'), 'Plum on pale', false]
  ]
  tiles.forEach((t, i) => { b += tile(160 + (i % 4) * (w4 + 36), dy + 150 + Math.floor(i / 4) * (hh + 130), w4, hh, t[0], t[1], t[2], t[3], t[0] === '#FFF8FB') })
  return { W, H, body: b }
}

export function register(c) {
  const E = (rel, o) => c.add('extras', () => c.emit(rel, { group: 'extras', ...o }))
  const f = faviconSheet()
  E('extras/favicon_sprite_check_1200x420.png', { ...f, use: 'Favicon legibility check at 16 to 180 px, light and dark' })
  const h = homeMock()
  E('extras/app_icon_home_screen_mock_1600x1000.png', { ...h, use: 'App icon preview on a drawn phone home screen' })
  const g1 = guide1()
  E('extras/brand_guidelines_page_1.png', { ...g1, use: 'Brand guideline page 1: palette and type (A4, 300 dpi)' })
  const g2 = guide2()
  E('extras/brand_guidelines_page_2.png', { ...g2, use: 'Brand guideline page 2: lockups, clear space, do and do not (A4, 300 dpi)' })
}

export default {
  id: 'K_extras_home',
  width: 1600,
  height: 1000,
  duration: 1,
  build({ theme }) {
    const h = homeMock()
    return doc({ width: h.W, height: h.H, theme, body: h.body })
  }
}
