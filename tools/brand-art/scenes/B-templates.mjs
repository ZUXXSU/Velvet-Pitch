import { doc, text, gradientText, abs } from '../lib/layout.mjs'
import { logoMark } from '../lib/glyphs.mjs'
import { logo } from '../lib/tokens.mjs'
import { icon } from '../lib/icons.mjs'
import { ornamentSvg } from '../lib/ornaments.mjs'

const W = 900
const H = 1200
const sh = '0 10px 26px rgba(214,39,127,0.18)'

const tile = (x, y, w, h, a, b, ic, r = 26) => abs(`<div style="position:absolute;left:${w / 2 - 28}px;top:${h / 2 - 28}px">${icon(ic, { size: 56, color: '#fff', stroke: 1.8 })}</div>`, { x, y, w, h, style: `border-radius:${r}px;background:linear-gradient(135deg,${a},${b});box-shadow:${sh};overflow:hidden` })
const bar = (x, y, w, h = 14, c = '#F3D6E4') => abs('', { x, y, w, h, style: `border-radius:${h}px;background:${c}` })
const av = (x, y, s, ring = '#fff') => abs(`<div style="position:absolute;left:${s * 0.3}px;top:${s * 0.16}px;width:${s * 0.4}px;height:${s * 0.4}px;border-radius:50%;background:#FFE3F0"></div><div style="position:absolute;left:${s * 0.16}px;top:${s * 0.6}px;width:${s * 0.68}px;height:${s * 0.6}px;border-radius:50%;background:#FFE3F0"></div>`, { x, y, w: s, h: s, style: `border-radius:50%;background:linear-gradient(145deg,#FF8DC2,#B79CFF);border:5px solid ${ring};overflow:hidden;box-shadow:${sh}` })
const stat = (x, y, w, v, l, bg = '#fff', col = '#3A0F2E') => abs(text(v, { font: 'display', size: 34, weight: 700, color: col, align: 'center', x: 0, y: 10, w }) + text(l, { size: 15, weight: 600, color: col, align: 'center', x: 0, y: 54, w, style: 'opacity:.65' }), { x, y, w, h: 88, style: `border-radius:22px;background:${bg};box-shadow:${sh}` })
const wm = (x, y) => abs(`<div style="width:44px;height:44px;margin-right:10px">${logoMark({ variant: 'colour', size: 44 })}</div>${gradientText('Velvet Pitch', { size: 44, align: 'left' })}`, { x, y, style: 'display:flex;align-items:center' })
const foot = (y, col = '#3A0F2E') => text('Portfolio · Booked via Velvet Pitch', { size: 18, weight: 600, color: col, x: 0, y, w: W, align: 'center', style: 'opacity:.55' })
const orn = (n, x, y, s, c, o = {}) => abs(ornamentSvg(n, { size: s, color: c, clay: true, seed: o.seed || 1, rot: o.rot || 0 }), { x: x - s / 2, y: y - s / 2, w: s, h: s })

const pal = [['#FF8DC2', '#FF4D9D', 'image'], ['#E3D5FF', '#B79CFF', 'video'], ['#FFE3A8', '#F2C46D', 'camera'], ['#FFB3D1', '#D6277F', 'heart'], ['#D9C9FF', '#FF8DC2', 'play'], ['#FFD0E4', '#B79CFF', 'image']]
const P = i => pal[i % pal.length]

const layouts = {
  minimal: () => abs('', { x: 0, y: 0, w: W, h: H, style: 'background:#FFFAFC' }) + wm(60, 50) + bar(60, 120, 780, 3, '#F3D6E4') +
    av(60, 170, 150) + text('Maya Rose', { font: 'display', size: 56, weight: 600, x: 240, y: 180, w: 560 }) + bar(240, 262, 300, 16) + bar(240, 292, 200, 12) +
    [0, 1, 2, 3].map(i => stat(60 + i * 200, 380, 180, ['128K', '6.4%', '84K', '42'][i], ['followers', 'engage', 'avg views', 'collabs'][i], '#FFE9F3')).join('') +
    [0, 1, 2, 3].map(i => tile(60 + (i % 2) * 400, 520 + Math.floor(i / 2) * 320, 380, 220, ...P(i))).join('') +
    [0, 1, 2, 3].map(i => bar(60 + (i % 2) * 400, 760 + Math.floor(i / 2) * 320 - 0, 220, 14, '#F3D6E4')).join('') + foot(1130),
  bold: () => abs('', { x: 0, y: 0, w: W, h: H, style: 'background:#FFF0F6' }) + wm(300, 44) +
    abs('', { x: 40, y: 120, w: 320, h: 1000, style: 'border-radius:36px;background:linear-gradient(160deg,#FF4D9D,' + logo.magenta + ');box-shadow:' + sh }) +
    av(90, 160, 220) + text('Maya Rose', { font: 'display', size: 44, weight: 800, color: '#fff', x: 60, y: 410, w: 280, align: 'center', fit: true }) + bar(110, 480, 180, 14, 'rgba(255,255,255,.55)') +
    [0, 1, 2, 3].map(i => stat(64, 540 + i * 108, 272, ['128K', '6.4%', '84K', '42'][i], ['followers', 'engage', 'avg views', 'collabs'][i], 'rgba(255,255,255,.2)', '#fff')).join('') +
    [0, 1, 2, 3, 4].map(i => tile(390, 120 + i * 200, 470, 176, ...P(i))).join('') + orn('sparkle4', 820, 90, 56, '#F2C46D') + foot(1150),
  editorial: () => abs('', { x: 0, y: 0, w: W, h: H, style: 'background:#FFF4F9' }) + wm(50, 40) +
    tile(50, 115, 800, 340, '#FFB3D1', '#B79CFF', 'image', 38) + abs(text('Spring glow', { size: 22, weight: 700, color: '#3A0F2E', x: 0, y: 8, w: 200, align: 'center' }), { x: 74, y: 395, w: 200, h: 40, style: 'border-radius:999px;background:rgba(255,255,255,.85)' }) +
    abs('', { x: 50, y: 480, w: 800, h: 190, style: `border-radius:30px;background:#fff;box-shadow:${sh}` }) + av(76, 505, 120, '#FFD9EA') + text('Maya Rose', { font: 'display', size: 44, weight: 600, x: 224, y: 508, w: 500 }) + bar(224, 574, 260, 14) +
    [0, 1, 2, 3].map(i => abs(text(['128K', '6.4%', '84K', '42'][i], { size: 26, weight: 700, color: '#D6277F', x: 0, y: 0, w: 120 }), { x: 520 + (i % 2) * 150, y: 510 + Math.floor(i / 2) * 60, w: 120, h: 40 })).join('') +
    [0, 1, 2].map(i => abs('', { x: 50, y: 700 + i * 150, w: 800, h: 130, style: `border-radius:26px;background:#fff;box-shadow:${sh}` }) + tile(66, 714 + i * 150, 170, 102, ...P(i + 2), 18) + bar(260, 724 + i * 150, 120, 12, '#FF8DC2') + bar(260, 756 + i * 150, 420, 16) + bar(260, 792 + i * 150, 220, 12)).join('') + foot(1160),
  grid: () => abs('', { x: 0, y: 0, w: W, h: H, style: 'background:linear-gradient(180deg,#FFE3F0,#F3E9FF)' }) + wm(50, 44) +
    abs('', { x: 40, y: 120, w: 820, h: 270, style: `border-radius:34px;background:rgba(255,255,255,.85);box-shadow:${sh}` }) + av(76, 150, 130, '#FFD9EA') + text('Maya Rose', { font: 'display', size: 50, weight: 600, x: 240, y: 160, w: 560 }) + bar(240, 232, 280, 14) +
    [0, 1, 2, 3].map(i => stat(72 + i * 196, 280, 176, ['128K', '6.4%', '84K', '42'][i], ['followers', 'engage', 'views', 'collabs'][i], '#FFE9F3')).slice(0, 4).join('') +
    Array.from({ length: 9 }, (_, i) => tile(40 + (i % 3) * 282, 420 + Math.floor(i / 3) * 250, 256, 226, ...P(i), 24)).join('') + foot(1165),
  split: () => abs('', { x: 0, y: 0, w: W, h: H, style: 'background:linear-gradient(160deg,#3A0F2E,#1B0D26)' }) + wm(50, 44) +
    abs('', { x: 40, y: 120, w: 820, h: 230, style: 'border-radius:32px;background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.12)' }) + av(72, 150, 150, '#F2C46D') + text('Maya Rose', { font: 'display', size: 52, weight: 600, color: '#fff', x: 252, y: 160, w: 560 }) + bar(252, 234, 280, 14, 'rgba(255,255,255,.3)') + bar(252, 264, 190, 12, 'rgba(255,255,255,.2)') +
    [0, 1, 2, 3].map(i => stat(40 + i * 208, 380, 188, ['128K', '6.4%', '84K', '42'][i], ['followers', 'engage', 'avg views', 'collabs'][i], 'rgba(242,196,109,.16)', '#F7D488')).join('') +
    [0, 1, 2, 3].map(i => tile(40 + (i % 2) * 420, 500 + Math.floor(i / 2) * 330, 400, 250, ...P(i + 1), 28) + bar(40 + (i % 2) * 420, 770 + Math.floor(i / 2) * 330, 220, 14, 'rgba(255,255,255,.35)') + bar(40 + (i % 2) * 420, 800 + Math.floor(i / 2) * 330, 140, 12, 'rgba(255,255,255,.2)')).join('') +
    orn('sparkle4', 830, 90, 56, '#F2C46D') + foot(1160, '#FFFFFF')
}

export default {
  id: 'B-templates',
  width: W,
  height: H,
  duration: 1,
  build({ variant = 'minimal' }) {
    return doc({ width: W, height: H, body: layouts[variant]() })
  }
}
