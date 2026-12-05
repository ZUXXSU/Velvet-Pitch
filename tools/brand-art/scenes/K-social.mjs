import { LC, doc, backdrop, lkAt, text, chip, accentLine, deco, mkAt, getTheme, ornamentEl, gradientText, glassCard, pill, avatar, icon, phone, screen, bgGradientCss } from '../lib/ext-K.mjs'

const dark = t => t === 'dark'

function avatarBody(theme, W) {
  const bg = backdrop({ theme, width: W, height: W, glitter: 24, bokeh: 3, seed: 6 })
  return bg + ornamentEl('sparkle4', { x: W * 0.84, y: W * 0.16, size: W * 0.1, color: '#F2C46D', clay: true, seed: 2 }) + ornamentEl('heart', { x: W * 0.16, y: W * 0.84, size: W * 0.1, color: '#FF4D9D', clay: true, seed: 3 }) + mkAt(dark(theme) ? 'dark' : 'colour', W * 0.62, W / 2, W / 2)
}

function banner({ W, H, theme, safe, tagline = true, seed = 3 }) {
  const p = getTheme(theme)
  const sx = safe ? safe.x : 0
  const sy = safe ? safe.y : 0
  const sw = safe ? safe.w : W
  const sh = safe ? safe.h : H
  const lh = tagline ? sh * 0.42 : sh * 0.56
  const probe = lkAt('horizontal', 'colour', theme, { x: 0, y: 0, h: lh })
  const lw = Math.min(probe.w, sw * 0.92)
  const l = lkAt('horizontal', 'colour', theme, { x: sx + sw / 2, y: sy + (tagline ? sh * 0.2 : sh * 0.22), w: lw, cx: true })
  const tg = tagline ? text('Creators and brands, beautifully matched.', { font: 'display', size: Math.max(14, sh * 0.13), weight: 600, italic: true, color: p.ink, x: sx, y: sy + sh * 0.2 + l.h + sh * 0.1, w: sw, align: 'center', fit: true, theme }) : ''
  const avoid = { x: sx + sw * 0.5 - lw / 2 - lh * 0.3, y: 0, w: lw + lh * 0.6, h: H }
  const sz = H * 0.2
  const dc = deco({ W, H, theme, seed, avoid, n: Math.round(W / H * 3.2), min: sz * 0.7, max: sz * 1.6, margin: H * 0.08 })
  return backdrop({ theme, width: W, height: H, glitter: Math.round(W / 50), bokeh: 2, seed }) + dc + l.html + tg
}

function highlight(name, ic, color) {
  const W = 1080
  const H = 1920
  const theme = 'light'
  const p = getTheme(theme)
  const d = 620
  const ring = `<div class="abs" style="left:${W / 2 - d / 2 - 36}px;top:${H / 2 - d / 2 - 36}px;width:${d + 72}px;height:${d + 72}px;border-radius:50%;background:rgba(255,255,255,.7);box-shadow:${p.shadowCss}"></div><div class="abs" style="left:${W / 2 - d / 2}px;top:${H / 2 - d / 2}px;width:${d}px;height:${d}px;border-radius:50%;background:${LC.background};box-shadow:inset 0 -18px 40px rgba(120,0,120,.3)"></div>`
  const i = `<div class="abs" style="left:${W / 2 - 170}px;top:${H / 2 - 170}px">${icon(ic, { size: 340, color: '#FFFFFF', stroke: 1.7, solid: true })}</div>`
  const orn = [['sparkle4', 0.8, 0.36, 130, '#F2C46D'], ['heart', 0.2, 0.62, 120, '#FF4D9D'], ['pearl', 0.8, 0.64, 90, '#FFFFFF'], ['bow', 0.22, 0.36, 140, color]].map((o, k) => ornamentEl(o[0], { x: W * o[1], y: H * o[2], size: o[3], color: o[4], clay: true, seed: k + 2 })).join('')
  return backdrop({ theme, width: W, height: H, glitter: 30, bokeh: 4, seed: 8 }) + orn + ring + i
}

function post(kind, theme = 'light') {
  const W = 1080
  const p = getTheme(theme)
  const bg = backdrop({ theme, width: W, height: W, glitter: 26, bokeh: 3, seed: 14 })
  const foot = lkAt('horizontal', 'colour', theme, { x: W / 2, y: 900, w: 340, cx: true }).html
  const corners = ornamentEl('sparkle4', { x: 960, y: 120, size: 110, color: '#F2C46D', clay: true, seed: 3 }) + ornamentEl('heart', { x: 120, y: 960, size: 100, color: '#FF4D9D', clay: true, seed: 4 })
  if (kind === 'announcement') {
    const a = gradientText('Big news', { size: 250, theme, x: 0, y: 150, w: W, style: 'padding:.1em 0' })
    const h = text('Something sparkly just landed on Velvet Pitch', { font: 'display', size: 76, weight: 600, color: p.ink, x: 100, y: 470, w: 880, align: 'center', lh: 1.15, theme })
    const c = chip({ label: 'Out now', x: 440, y: 760, size: 34, active: true, theme })
    return bg + corners + a + h + c + foot
  }
  if (kind === 'quote') {
    const q = `<div class="abs" style="left:100px;top:60px;font-family:'Fraunces',serif;font-weight:700;font-size:340px;line-height:1;color:${p.accent};opacity:.9">&ldquo;</div>`
    const t = text('Velvet Pitch made my first brand deal feel effortless.', { font: 'display', size: 70, weight: 600, italic: true, color: p.ink, x: 110, y: 330, w: 860, lh: 1.2, theme })
    const who = avatar({ size: 110, x: 110, y: 700, ring: true, seed: 2, theme }) + text('Maya Rose', { x: 250, y: 712, size: 40, weight: 700, theme }) + text('Beauty creator', { x: 250, y: 762, size: 28, color: p.onSurfaceVariant, theme })
    return bg + corners + q + t + who + lkAt('horizontal', 'colour', theme, { x: 700, y: 900, w: 280 }).html.replace('', '')
  }
  if (kind === 'stat') {
    const n = gradientText('12K+', { font: 'display', size: 330, theme, x: 0, y: 190, w: W, style: 'font-weight:700;padding:.08em 0' })
    const l = text('creators paid on time', { font: 'display', size: 72, weight: 600, color: p.ink, x: 100, y: 580, w: 880, align: 'center', theme })
    const s = text('and counting', { font: 'script', size: 110, color: p.accent, x: 100, y: 680, w: 880, align: 'center', theme })
    return bg + corners + n + l + s + foot
  }
  const tip = gradientText('Tip', { size: 230, theme, x: 100, y: 90, w: 400, align: 'left', style: 'padding:.1em 0' })
  const num = text('#01', { font: 'display', size: 150, weight: 700, color: p.ink, x: 440, y: 190, theme })
  const rows = ['Lead with your best reel', 'Quote a clear rate', 'Follow up in 48 hours'].map((s, i) => glassCard({ x: 100, y: 440 + i * 140, w: 880, h: 112, r: 56, theme, inner: `<div class="abs" style="left:28px;top:20px;width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]});display:flex;align-items:center;justify-content:center">${icon('check', { size: 40, color: '#fff', stroke: 3 })}</div>${text(s, { x: 130, y: 30, size: 40, weight: 600, theme })}` })).join('')
  return bg + corners + tip + num + rows + foot
}

function story(kind) {
  const W = 1080
  const H = 1920
  const theme = 'light'
  const p = getTheme(theme)
  const bg = backdrop({ theme, width: W, height: H, glitter: 44, bokeh: 6, seed: 19 })
  const orn = deco({ W, H, theme, seed: 5, avoid: { x: 60, y: 480, w: 960, h: 960 }, n: 10, min: 90, max: 190, margin: 80 })
  const logo = lkAt('horizontal', 'colour', theme, { x: W / 2, y: 280, w: 440, cx: true }).html
  if (kind === 'announcement') {
    return bg + orn + logo + gradientText('Big news', { size: 280, theme, x: 0, y: 640, w: W, style: 'padding:.1em 0' }) + text('Something sparkly is here', { font: 'display', size: 84, weight: 600, color: p.ink, x: 100, y: 1000, w: 880, align: 'center', lh: 1.15, theme }) + pill({ label: 'Tap to learn more', x: 240, y: 1380, w: 600, h: 120, size: 42, theme })
  }
  if (kind === 'quote') {
    return bg + orn + logo + `<div class="abs" style="left:120px;top:540px;font-family:'Fraunces',serif;font-weight:700;font-size:380px;line-height:1;color:${p.accent}">&ldquo;</div>` + text('Pitch brands. Get paid. Glow up.', { font: 'display', size: 88, weight: 600, italic: true, color: p.ink, x: 120, y: 880, w: 840, lh: 1.15, theme }) + text('Maya Rose', { x: 120, y: 1260, size: 44, weight: 700, theme })
  }
  const box = (v, l, i) => glassCard({ x: 90 + i * 300, y: 900, w: 270, h: 300, r: 48, theme, inner: text(v, { x: 0, y: 60, w: 270, size: 120, weight: 700, font: 'display', align: 'center', theme }) + text(l, { x: 0, y: 210, w: 270, size: 34, color: p.onSurfaceVariant, align: 'center', theme }) })
  return bg + orn + logo + gradientText('Launching soon', { size: 170, theme, x: 0, y: 560, w: W, style: 'padding:.1em 0' }) + box('03', 'days', 0) + box('12', 'hours', 1) + box('45', 'mins', 2) + text('Set a reminder', { font: 'display', size: 56, italic: true, weight: 600, color: p.ink, x: 100, y: 1380, w: 880, align: 'center', theme })
}

function thumb(variant) {
  const W = 1280
  const H = 720
  const theme = variant === 1 ? 'light' : 'dark'
  const p = getTheme(theme)
  const bg = backdrop({ theme, width: W, height: H, glitter: 30, bokeh: 4, seed: 22 + variant })
  const av = `<div class="abs" style="left:790px;top:110px;width:400px;height:400px">${avatar({ size: 400, ring: true, seed: variant + 1, theme, initial: 'M' })}</div>`
  const orn = ornamentEl('heart', { x: 1130, y: 100, size: 120, color: '#FF4D9D', clay: true, seed: 3, rot: 14 }) + ornamentEl('sparkle4', { x: 780, y: 560, size: 100, color: '#F2C46D', clay: true, seed: 4 }) + ornamentEl('bow', { x: 1180, y: 580, size: 140, color: '#B79CFF', clay: true, seed: 5 })
  const t = variant === 1
    ? text('How I land', { font: 'display', size: 100, weight: 700, color: p.ink, x: 70, y: 120, w: 700, fit: true, theme }) + gradientText('brand deals', { size: 190, theme, x: 40, y: 220, w: 720, align: 'left', style: 'padding:.1em 0' }) + chip({ label: 'Step by step', x: 76, y: 520, size: 40, active: true, theme })
    : text('My first', { font: 'display', size: 100, weight: 700, color: p.ink, x: 70, y: 120, w: 700, fit: true, theme }) + gradientText('$5K month', { size: 190, theme, x: 40, y: 220, w: 720, align: 'left', style: 'padding:.1em 0' }) + chip({ label: 'Real numbers', x: 76, y: 520, size: 40, active: true, theme })
  return bg + orn + av + t
}

function og(kind) {
  const W = 1200
  const H = 630
  const theme = 'light'
  const p = getTheme(theme)
  const bg = backdrop({ theme, width: W, height: H, glitter: 26, bokeh: 3, seed: 30 })
  const l = lkAt('horizontal', 'colour', theme, { x: 90, y: 90, w: 520 })
  const heads = { brand: ['Where creators and brands', 'click'], creators: ['Pitch brands.', 'Get paid'], brands: ['Find your perfect', 'creator'] }[kind]
  const t = accentLine({ line: heads[0], accent: heads[1], x: 90, y: 250, w: 760, size: 74, theme, align: 'left' })
  const orn = deco({ W, H, theme, seed: 40 + heads[0].length, avoid: { x: 0, y: 60, w: 880, h: 520 }, n: 5, min: 110, max: 190, margin: 60 })
  const ph = phone({ x: 900, y: 120, w: 240, vw: 900, vh: 1500, theme, inner: screen(kind === 'brands' ? 'dashboard' : kind === 'creators' ? 'payouts' : 'discover', { vw: 900, vh: 1500, theme }) })
  return bg + orn + l.html + t.html + ph.html
}

export function register(c) {
  const E = (rel, o) => c.add('social', () => c.emit(rel, { group: 'social', ...o }))
  E('social/avatar_1080_light.png', { W: 1080, H: 1080, body: avatarBody('light', 1080), use: 'Profile avatar (circle crop safe), light' })
  E('social/avatar_1080_dark.png', { W: 1080, H: 1080, theme: 'dark', body: avatarBody('dark', 1080), use: 'Profile avatar, dark' })
  E('social/whatsapp_business_profile_640.png', { W: 640, H: 640, body: avatarBody('light', 640), use: 'WhatsApp Business profile photo' })
  const bn = [
    ['linkedin_banner_1584x396', 1584, 396, null, 'LinkedIn company banner'],
    ['x_header_1500x500', 1500, 500, { x: 120, y: 60, w: 1260, h: 380 }, 'X / Twitter header'],
    ['youtube_banner_2560x1440', 2560, 1440, { x: 507, y: 509, w: 1546, h: 423 }, 'YouTube channel banner (title inside the 1546x423 safe area)'],
    ['facebook_cover_820x312', 820, 312, { x: 90, y: 20, w: 640, h: 272 }, 'Facebook cover'],
    ['facebook_cover_1640x624', 1640, 624, { x: 180, y: 40, w: 1280, h: 544 }, 'Facebook cover, 2x']
  ]
  for (const [n, W, H, safe, use] of bn) for (const th of ['light', 'dark']) E(`social/${n}_${th}.png`, { W, H, theme: th, body: banner({ W, H, theme: th, safe: safe || { x: 120, y: 10, w: W - 240, h: H - 20 }, seed: 5 }), use: `${use}, ${th}` })
  const hl = [['campaigns', 'megaphone', '#FF4D9D'], ['creators', 'users', '#B79CFF'], ['payouts', 'wallet', '#F2C46D'], ['tips', 'sparkles', '#FF8DC2'], ['press', 'award', '#B79CFF'], ['hello', 'heart', '#FF4D9D']]
  hl.forEach(([n, ic, col], i) => E(`social/instagram_highlight_${i + 1}_${n}_1080x1920.png`, { W: 1080, H: 1920, body: highlight(n, ic, col), use: `Instagram highlight cover: ${n}` }))
  ;['announcement', 'quote', 'stat', 'tip'].forEach((k, i) => E(`social/post_${i + 1}_${k}_1080x1080.png`, { W: 1080, H: 1080, body: post(k), use: `Instagram or LinkedIn post template: ${k}` }))
  ;['announcement', 'quote', 'countdown'].forEach((k, i) => E(`social/story_${i + 1}_${k}_1080x1920.png`, { W: 1080, H: 1920, body: story(k), use: `Story template: ${k}` }))
  ;[1, 2].forEach(v => E(`social/youtube_thumbnail_${v}_1280x720.png`, { W: 1280, H: 720, theme: v === 1 ? 'light' : 'dark', body: thumb(v), use: `YouTube thumbnail template ${v}` }))
  ;['brand', 'creators', 'brands'].forEach(k => E(`social/opengraph_${k}_1200x630.png`, { W: 1200, H: 630, body: og(k), use: `Open Graph image: ${k}` }))
}

export default {
  id: 'K_social_og',
  width: 1200,
  height: 630,
  duration: 1,
  build({ theme }) {
    return doc({ width: 1200, height: 630, theme, body: og('brand') })
  }
}
