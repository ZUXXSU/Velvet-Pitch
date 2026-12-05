import { doc, backdrop } from '../lib/layout.mjs'
import { cssC, orn, applyCard, creditsChip, notifCard, chartCard, creatorMini, payChip, lockChip, phoneIllus, ringLight, cameraIllus, storefront, shoppingBag, megaphoneIllus, helperScript } from '../lib/ext-C.mjs'

const fl = (amp, k, ph, tilt = 2) => `--amp:${amp};--k:${k};--ph:${ph};--tilt:${tilt};`

function creator(th, W, H, big) {
  const u = W / 1200
  let b = backdrop({ theme: th, width: W, height: H, glitter: 30, bokeh: 4, seed: 61 })
  b += `<div class="abs" style="left:${W * 0.12}px;top:${H * 0.9}px;width:${W * 0.76}px;height:${H * 0.06}px;border-radius:50%;background:radial-gradient(closest-side,rgba(214,39,127,.28),transparent)"></div>`
  b += ringLight(th, { x: W * 0.07, y: H * 0.06, r: 150 * u, cls: 'fl', style: fl(8, 1, 0.1, 1) })
  b += phoneIllus(th, { x: W * 0.4, y: H * 0.1, w: 290 * u, rot: -5, cls: 'fl', style: fl(10, 1, 0.3, 1), screen: applyCard(th, { x: 12 * u, y: 70 * u, s: (266 * u) / 720 }) + creditsChip(th, { x: 24 * u, y: 330 * u, s: (200 * u) / 330 }) })
  b += cameraIllus(th, { x: W * 0.17, y: H * 0.7, w: 230 * u, rot: -6, cls: 'fl', style: fl(8, 2, 0.5, 2) })
  b += notifCard(th, { x: W * 0.64, y: H * 0.18, s: 0.7 * u, cls: 'fl', style: `rotate:3deg;${fl(10, 1, 0.2)}` }, 'New offer accepted', 'Rosé Atelier approved your pitch', 'bell')
  b += payChip(th, { x: W * 0.66, y: H * 0.62, s: 0.82 * u, cls: 'fl', style: `rotate:-3deg;${fl(10, 2, 0.6)}` })
  const items = [['heart', 0.6, 0.08, 120, '#FF4D9D'], ['heart', 0.9, 0.46, 100, '#FF8DC2'], ['heart', 0.36, 0.62, 80, '#FF4D9D'], ['bow', 0.9, 0.82, 140, '#FF8DC2'], ['sparkle4', 0.32, 0.08, 80, '#F2C46D'], ['sparkle4', 0.62, 0.52, 70, '#FFFFFF'], ['star5', 0.5, 0.9, 80, '#F2C46D'], ['pearl', 0.05, 0.62, 80, '#FFFFFF'], ['coin', 0.93, 0.1, 90, '#F2C46D']]
  items.forEach(([n, ax, ay, s, c], i) => {
    b += orn(n, { x: W * ax, y: H * ay, size: s * u, color: c, rot: i % 2 ? 12 : -12, cls: n === 'sparkle4' ? 'tw' : '', fl: { amp: 10, k: 1, ph: i * 0.13, tilt: 4 } })
  })
  return b
}

function brand(th, W, H, big) {
  const u = W / 1200
  let b = backdrop({ theme: th, width: W, height: H, glitter: 30, bokeh: 4, seed: 71 })
  b += `<div class="abs" style="left:${W * 0.08}px;top:${H * 0.9}px;width:${W * 0.84}px;height:${H * 0.06}px;border-radius:50%;background:radial-gradient(closest-side,rgba(214,39,127,.28),transparent)"></div>`
  b += storefront(th, { x: W * 0.06, y: H * 0.26, w: 460 * u, cls: 'fl', style: fl(6, 1, 0.1, 0) })
  b += shoppingBag(th, { x: W * 0.4, y: H * 0.56, w: 190 * u, cls: 'fl', style: fl(8, 2, 0.4, 2) })
  b += megaphoneIllus(th, { x: W * 0.3, y: H * 0.06, w: 220 * u, rot: -12, cls: 'fl', style: fl(8, 1, 0.3, 2) })
  b += chartCard(th, { x: W * 0.6, y: H * 0.16, s: 0.5 * u, cls: 'fl', style: `rotate:2deg;${fl(10, 1, 0.2)}` })
  b += creatorMini(th, { x: W * 0.62, y: H * 0.68, s: 0.62 * u, cls: 'fl', style: `rotate:-2deg;${fl(10, 2, 0.5)}` })
  b += lockChip(th, { x: W * 0.01, y: H * 0.07, s: 0.5 * u, cls: 'fl', style: `rotate:-3deg;${fl(8, 1, 0.6)}` })
  const items = [['heart', 0.56, 0.52, 100, '#FF4D9D'], ['bow', 0.93, 0.08, 120, '#FF8DC2'], ['sparkle4', 0.56, 0.08, 80, '#F2C46D'], ['star5', 0.95, 0.6, 80, '#F2C46D'], ['pearl', 0.03, 0.88, 80, '#FFFFFF'], ['coin', 0.36, 0.5, 80, '#F2C46D'], ['heart', 0.08, 0.5, 90, '#FF8DC2'], ['sparkle4', 0.9, 0.9, 70, '#FFFFFF']]
  items.forEach(([n, ax, ay, s, c], i) => {
    b += orn(n, { x: W * ax, y: H * ay, size: s * u, color: c, rot: i % 2 ? 12 : -12, cls: n === 'sparkle4' ? 'tw' : '', fl: { amp: 10, k: 1, ph: i * 0.13, tilt: 4 } })
  })
  return b
}

export default {
  id: 'C-illus',
  width: 1200,
  height: 800,
  duration: 8,
  loop: true,
  stillT: 0,
  build({ theme, variant = 'creator', W = 1200, H = 800 }) {
    const fn = variant === 'brand' ? brand : creator
    return doc({ width: W, height: H, theme, body: fn(theme, W, H) + helperScript(), css: cssC(theme) })
  },
  timeline(VP, tl, ctx) {
    window.CX.ambient(VP, tl, ctx)
  }
}
