import { doc, backdrop } from '../lib/layout.mjs'
import { logoMark } from '../lib/glyphs.mjs'
import { cssC, orn, applyCard, creatorBadge, notifCard, payChip, creditsChip, lockChip, creatorMini, logoBadge, helperScript } from '../lib/ext-C.mjs'

const fl = (amp, k, ph, tilt = 2) => `--amp:${amp};--k:${k};--ph:${ph};--tilt:${tilt};`

function landing(th, W, H) {
  const mk = logoMark({ variant: th === 'dark' ? 'colour' : 'colour', size: 170, id: 'hm' })
  let b = backdrop({ theme: th, width: W, height: H, glitter: 46, bokeh: 6, seed: 31 })
  b += `<div class="abs" style="left:1100px;top:-200px;width:1100px;height:1100px;background:radial-gradient(circle,${th === 'dark' ? 'rgba(107,79,208,.35)' : 'rgba(183,156,255,.45)'},transparent 65%)"></div>`
  b += orn('ribbonCurl', { x: 1000, y: 980, size: 190, color: '#FF8DC2', rot: -20, fl: { amp: 14, k: 1, ph: 0.3, tilt: 4 } })
  b += orn('bow', { x: 1840, y: 560, size: 170, color: '#FF4D9D', rot: 12, fl: { amp: 12, k: 2, ph: 0.1, tilt: 4 } })
  b += orn('heart', { x: 1000, y: 330, size: 130, color: '#FF4D9D', rot: -14, fl: { amp: 16, k: 1, ph: 0.5, tilt: 4 } })
  b += orn('pearl', { x: 1880, y: 930, size: 100, color: '#FFFFFF', fl: { amp: 10, k: 2, ph: 0.7 } })
  b += orn('heart', { x: 1750, y: 780, size: 110, color: '#FF8DC2', rot: 14, fl: { amp: 14, k: 1, ph: 0.8, tilt: 5 } })
  b += orn('sparkle4', { x: 960, y: 140, size: 90, color: '#F2C46D', cls: 'tw' })
  b += orn('sparkle4', { x: 1620, y: 960, size: 80, color: '#FFFFFF', cls: 'tw' })
  b += orn('sparkle4', { x: 1300, y: 760, size: 64, color: '#F2C46D', cls: 'tw' })
  b += orn('star5', { x: 1250, y: 1010, size: 90, color: '#F2C46D', rot: 10, fl: { amp: 12, k: 2, ph: 0.4, tilt: 6 } })
  b += orn('coin', { x: 1860, y: 300, size: 100, color: '#F2C46D', fl: { amp: 12, k: 1, ph: 0.6, tilt: 5 } })
  b += applyCard(th, { x: 1060, y: 110, s: 0.74, cls: 'fl', style: `rotate:2.5deg;${fl(14, 1, 0)}` })
  b += creatorBadge(th, { x: 1560, y: 480, s: 0.9, cls: 'fl', style: `rotate:-3deg;${fl(16, 1, 0.35)}` })
  b += notifCard(th, { x: 960, y: 640, s: 0.92, cls: 'fl', style: `rotate:-2deg;${fl(10, 2, 0.2)}` })
  b += payChip(th, { x: 1130, y: 830, s: 0.95, cls: 'fl', style: `rotate:2deg;${fl(12, 1, 0.65)}` })
  b += creditsChip(th, { x: 1490, y: 60, s: 0.6, cls: 'fl', style: `rotate:4deg;${fl(10, 2, 0.5)}` })
  b += logoBadge(mk, 170, { x: 1700, y: 110, cls: 'fl', style: fl(12, 1, 0.15, 5) })
  b += '<div class="abs sweep" style="inset:0"></div>'
  return b
}

function authPanel(th, W, H) {
  let b = backdrop({ theme: th, width: W, height: H, glitter: 40, bokeh: 5, seed: 41 })
  b += orn('ribbonCurl', { x: 90, y: 820, size: 260, color: '#FF8DC2', rot: 80, fl: { amp: 18, k: 1, ph: 0.2, tilt: 5 } })
  b += creatorMini(th, { x: 300, y: 150, s: 0.7, cls: 'fl', style: `rotate:-3deg;${fl(14, 1, 0.1)}` })
  b += notifCard(th, { x: 90, y: 330, s: 0.8, cls: 'fl', style: `rotate:2deg;${fl(12, 1, 0.5)}` })
  b += lockChip(th, { x: 580, y: 1270, s: 0.78, cls: 'fl', style: `rotate:3deg;${fl(12, 1, 0.3)}` })
  b += payChip(th, { x: 120, y: 1390, s: 0.82, cls: 'fl', style: `rotate:-3deg;${fl(12, 1, 0.7)}` })
  const items = [['heart', 1060, 520, 140, '#FF4D9D'], ['bow', 1090, 1100, 150, '#FF8DC2'], ['pearl', 130, 560, 90, '#FFFFFF'], ['heart', 170, 1130, 120, '#FF8DC2'], ['sparkle4', 1020, 80, 100, '#F2C46D'], ['star5', 640, 90, 80, '#F2C46D'], ['coin', 1070, 840, 100, '#F2C46D'], ['pearl', 420, 1560, 80, '#FFFFFF'], ['sparkle4', 90, 1490, 80, '#FFFFFF']]
  items.forEach(([n, x, y, s, c], i) => {
    b += orn(n, { x, y, size: s, color: c, rot: (i % 2 ? 12 : -12), cls: n === 'sparkle4' ? 'tw' : '', fl: { amp: 14, k: i % 2 ? 2 : 1, ph: i * 0.13, tilt: 4 } })
  })
  b += '<div class="abs sweep" style="inset:0"></div>'
  return b
}

function admin(th, W, H) {
  let b = backdrop({ theme: th, width: W, height: H, glitter: 36, bokeh: 6, seed: 51 })
  const items = [['heart', 150, 190, 150, '#FF8DC2'], ['bow', 1780, 170, 160, '#FF4D9D'], ['pearl', 330, 910, 90, '#FFFFFF'], ['heart', 1760, 880, 150, '#B79CFF'], ['sparkle4', 90, 560, 90, '#F2C46D'], ['star5', 1850, 520, 80, '#F2C46D'], ['bow', 140, 900, 140, '#B79CFF'], ['coin', 1560, 990, 90, '#F2C46D'], ['sparkle4', 640, 90, 70, '#FFFFFF'], ['sparkle4', 1300, 1000, 70, '#FFFFFF']]
  items.forEach(([n, x, y, s, c], i) => {
    b += orn(n, { x, y, size: s, color: c, rot: (i % 2 ? 10 : -10), cls: n === 'sparkle4' ? 'tw' : '', style: 'opacity:.8;', fl: { amp: 8, k: i % 2 ? 2 : 1, ph: i * 0.11, tilt: 3 } })
  })
  b += creatorMini(th, { x: 60, y: 380, s: 0.4, cls: 'fl', style: `rotate:-4deg;opacity:.6;${fl(8, 1, 0.2)}` })
  b += payChip(th, { x: 1600, y: 660, s: 0.55, cls: 'fl', style: `rotate:3deg;opacity:.6;${fl(8, 1, 0.6)}` })
  b += '<div class="abs sweep" style="inset:0"></div>'
  return b
}

const kinds = {
  landing: [1920, 1080, 8, landing],
  panel: [1200, 1600, 6, authPanel],
  admin: [1920, 1080, 8, admin]
}

export default {
  id: 'C-hero',
  width: 1920,
  height: 1080,
  duration: 8,
  loop: true,
  stillT: 0,
  build({ theme, variant = 'landing' }) {
    const [W, H, , fn] = kinds[variant]
    return doc({ width: W, height: H, theme, body: fn(theme, W, H) + helperScript(), css: cssC(theme) })
  },
  timeline(VP, tl, ctx) {
    window.CX.ambient(VP, tl, ctx)
  }
}
