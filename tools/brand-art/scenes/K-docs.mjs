import { LC, doc, backdrop, lkAt, text, chip, accentLine, deco, mkAt, getTheme, ornamentEl, gradientText, glassCard, ornamentSvg } from '../lib/ext-K.mjs'

function emailHeader(theme) {
  const W = 600
  const H = 200
  const p = getTheme(theme)
  const l = lkAt('horizontal', 'colour', theme, { x: W / 2, y: 52, w: 300, cx: true })
  const tg = text('Creators and brands, beautifully matched.', { font: 'display', size: 14, weight: 600, italic: true, color: p.ink, x: 0, y: 52 + l.h + 12, w: W, align: 'center', theme })
  const orn = [['heart', 62, 56, 44, -12, '#FF4D9D'], ['sparkle4', 110, 150, 26, 0, '#F2C46D'], ['bow', 538, 54, 46, 10, '#B79CFF'], ['pearl', 494, 150, 24, 0, '#FFFFFF'], ['sparkle4', 560, 140, 20, 0, '#FFFFFF']].map((o, i) => ornamentEl(o[0], { x: o[1], y: o[2], size: o[3], rot: o[4], color: o[5], clay: o[0] !== 'sparkle4', seed: i + 2 })).join('')
  return backdrop({ theme, width: W, height: H, glitter: 10, bokeh: 1, seed: 3 }) + orn + l.html + tg
}

function divider(theme) {
  const W = 600
  const c = theme === 'dark' ? [LC.wordmark.dark[1], '#FF7DB8', '#F7D488'] : ['#FF4D9D', '#D6277F', '#F2C46D']
  const line = (x, dir) => `<div class="abs" style="left:${x}px;top:19px;width:230px;height:2px;border-radius:2px;background:linear-gradient(${dir},${c[0]},${c[0]}00)"></div>`
  const mid = ornamentEl('sparkle4', { x: 300, y: 20, size: 30, color: c[2] }) + ornamentEl('sparkle4', { x: 256, y: 22, size: 14, color: c[0] }) + ornamentEl('sparkle4', { x: 344, y: 22, size: 14, color: c[0] }) + ornamentEl('heart', { x: 222, y: 20, size: 10, color: c[1] }) + ornamentEl('heart', { x: 378, y: 20, size: 10, color: c[1] })
  return line(0, '270deg') + line(370, '90deg') + mid
}

function letterhead() {
  const W = 2480
  const H = 400
  const theme = 'light'
  const p = getTheme(theme)
  const bg = `<div class="abs" style="inset:0;background:linear-gradient(90deg,#FFF8FB,#FFEAF3 60%,#F4EBFF)"></div><div class="abs" style="left:0;bottom:0;width:${W}px;height:10px;background:linear-gradient(90deg,${LC.wordmark.light[0]},${LC.wordmark.light[1]} 60%,#B79CFF)"></div>`
  const l = lkAt('horizontal', 'colour', theme, { x: 160, y: 80, h: 190 })
  const t = text('Creators and brands, beautifully matched.', { font: 'display', size: 54, weight: 600, italic: true, color: p.ink, x: 1100, y: 148, w: 1220, align: 'right', fit: true, theme })
  const orn = ornamentEl('sparkle4', { x: 2380, y: 90, size: 70, color: '#F2C46D' }) + ornamentEl('heart', { x: 1040, y: 190, size: 50, color: '#FF4D9D', clay: true, seed: 2 })
  return bg + orn + l.html + t
}

function cover(theme) {
  const W = 2480
  const H = 3508
  const p = getTheme(theme)
  const l = lkAt('stacked', 'colour', theme, { x: W / 2, y: 940, w: 1180, cx: true })
  const cap = accentLine({ line: 'Where creators', accent: 'shine', x: 240, y: 940 + l.h + 160, w: W - 480, size: 130, theme })
  const avoid = { x: 300, y: 800, w: W - 600, h: 1900 }
  const rule = `<div class="abs" style="left:${W / 2 - 220}px;top:${H - 360}px;width:440px;height:6px;border-radius:3px;background:linear-gradient(90deg,${LC.wordmark.light[0]},${LC.wordmark.light[1]})"></div>`
  return backdrop({ theme, width: W, height: H, glitter: 90, bokeh: 8, seed: 17 }) + deco({ W, H, theme, seed: 61, avoid, n: 22, min: 150, max: 330, margin: 160 }) + l.html + cap.html + rule
}

function slide(kind) {
  const W = 1920
  const H = 1080
  const theme = 'light'
  const p = getTheme(theme)
  const bg = backdrop({ theme, width: W, height: H, glitter: 28, bokeh: 4, seed: 24 })
  if (kind === 'title') {
    const l = lkAt('horizontal', 'colour', theme, { x: 150, y: 180, w: 760 })
    const a = accentLine({ line: 'Presentation title', accent: 'goes here', x: 150, y: 460, w: 1000, size: 110, theme, align: 'left' })
    return bg + deco({ W, H, theme, seed: 7, avoid: { x: 0, y: 120, w: 1200, h: 840 }, n: 6, min: 150, max: 280, margin: 90 }) + l.html + a.html
  }
  if (kind === 'section') {
    const g = `<div class="abs" style="inset:0;background:linear-gradient(135deg,${LC.wordmark.light[0]},${LC.wordmark.light[1]})"></div><div class="abs" style="left:-200px;top:-200px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.35),rgba(255,255,255,0) 70%)"></div>`
    const lw = lkAt('horizontal', 'white', theme, { x: 150, y: 90, w: 360 })
    const n = text('01', { font: 'display', size: 380, weight: 700, color: '#FFFFFF', x: 150, y: 280, w: 700, theme })
    const t = text('Section title', { font: 'display', size: 120, weight: 600, italic: true, color: '#FFFFFF', x: 150, y: 700, w: 1300, fit: true, theme })
    return g + ornamentEl('sparkle4', { x: 1620, y: 220, size: 220, color: '#FFFFFF' }) + ornamentEl('heart', { x: 1560, y: 760, size: 260, color: '#FFB3D1', clay: true, seed: 3 }) + ornamentEl('pearl', { x: 1750, y: 520, size: 120, color: '#FFFFFF', clay: true, seed: 3 }) + lw.html + n + t
  }
  if (kind === 'content') {
    const l = lkAt('horizontal', 'colour', theme, { x: W - 400, y: 84, w: 300 })
    const card = glassCard({ x: 100, y: 250, w: W - 200, h: 720, r: 64, theme, inner: '' })
    const t = text('Slide title', { font: 'display', size: 84, weight: 700, color: p.ink, x: 100, y: 130, w: 1200, theme })
    return bg + t + card + l.html + ornamentEl('sparkle4', { x: W - 150, y: 200, size: 80, color: '#F2C46D' })
  }
  const a = gradientText('Thank you', { size: 360, theme, x: 0, y: 270, w: W, style: 'padding:.1em 0' })
  const l = lkAt('horizontal', 'colour', theme, { x: W / 2, y: 800, w: 560, cx: true })
  return bg + deco({ W, H, theme, seed: 13, avoid: { x: 300, y: 200, w: 1320, h: 700 }, n: 10, min: 120, max: 240, margin: 80 }) + a + l.html
}

export function register(c) {
  const E = (rel, o) => c.add('docs', () => c.emit(rel, { group: 'docs', ...o }))
  for (const th of ['light', 'dark']) {
    E(`email/email_header_600x200_${th}.png`, { W: 600, H: 200, theme: th, body: emailHeader(th), use: `Email header banner, ${th}` })
    E(`email/email_header_1200x400_${th}.png`, { W: 600, H: 200, scale: 2, theme: th, body: emailHeader(th), use: `Email header banner @2x, ${th}` })
    E(`email/email_footer_divider_600x40_${th}.png`, { W: 600, H: 40, theme: th, transparent: true, body: divider(th), use: `Email footer sparkle divider, transparent, for ${th} emails` })
  }
  E('documents/letterhead_banner_2480x400.png', { W: 2480, H: 400, body: letterhead(), use: 'Invoice and letterhead top banner (A4 at 300 dpi)' })
  for (const th of ['light', 'dark']) E(`documents/pdf_cover_a4_${th}_2480x3508.png`, { W: 2480, H: 3508, theme: th, body: cover(th), use: `PDF cover page background, A4 at 300 dpi, ${th}` })
  ;['title', 'section', 'content', 'thanks'].forEach((k, i) => E(`slides/slide_${i + 1}_${k}_1920x1080.png`, { W: 1920, H: 1080, body: slide(k), use: `Slide deck background: ${k}` }))
}

export default {
  id: 'K_docs_slide',
  width: 1920,
  height: 1080,
  duration: 1,
  build({ theme }) {
    return doc({ width: 1920, height: 1080, theme, body: slide('title') })
  }
}
