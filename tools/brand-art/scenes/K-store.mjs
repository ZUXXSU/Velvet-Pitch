import { LC, doc, backdrop, lkAt, text, chip, accentLine, deco, phone, screen, storeShot, mkAt, getTheme, ornamentEl, screenKinds, bgGradientCss } from '../lib/ext-K.mjs'

function feature(theme) {
  const W = 1024
  const H = 500
  const p = getTheme(theme)
  const l = lkAt('horizontal', 'colour', theme, { x: 64, y: 118, w: 540 })
  const tag = text('Creators and brands, beautifully matched.', { font: 'display', size: 34, weight: 600, italic: true, color: p.ink, x: 70, y: 118 + l.h + 24, w: 560, lh: 1.25, theme })
  const chips = ['Discover', 'Pitch', 'Get paid'].map((s, i) => chip({ label: s, x: 70 + i * 160, y: 118 + l.h + 130, size: 24, active: i === 0, theme })).join('')
  const ph = phone({ x: 700, y: 60, w: 270, vw: 900, vh: 1500, theme, inner: screen('discover', { vw: 900, vh: 1500, theme }) })
  const ph2 = phone({ x: 600, y: 150, w: 210, vw: 900, vh: 1500, theme, inner: screen('payouts', { vw: 900, vh: 1500, theme }) })
  const orn = [['heart', 650, 52, 70, -12, '#FF4D9D'], ['sparkle4', 990, 40, 50, 0, '#F2C46D'], ['pearl', 560, 440, 44, 0, '#FFFFFF'], ['sparkle4', 40, 56, 42, 0, '#FFFFFF']].map((o, i) => ornamentEl(o[0], { x: o[1], y: o[2], size: o[3], rot: o[4], color: o[5], clay: o[0] !== 'sparkle4', seed: i + 3 })).join('')
  return { W, H, body: backdrop({ theme, width: W, height: H, glitter: 22, bokeh: 3, seed: 4 }) + orn + l.html + tag + chips + ph2.html + ph.html }
}

function playIcon() {
  const S = 512
  const bg = `<div class="abs" style="inset:0;background:${LC.background}"></div>`
  return { W: S, H: S, body: bg + mkAt('colour', 640, 256, 256) }
}

function poster(theme, stacked) {
  const W = 1290
  const H = 2796
  const p = getTheme(theme)
  const l = lkAt('stacked', 'colour', theme, { x: W / 2, y: H * 0.3, w: 800, cx: true })
  const cap = accentLine({ line: 'Where creators', accent: 'shine', x: W * 0.08, y: H * 0.3 + l.h + 130, w: W * 0.84, size: 96, theme })
  const avoid = { x: W * 0.05, y: H * 0.26, w: W * 0.9, h: H * 0.38 }
  return { W, H, theme, body: backdrop({ theme, width: W, height: H, glitter: 60, bokeh: 8, seed: 12 }) + deco({ W, H, theme, seed: 31, avoid, n: 16, min: 90, max: 200, margin: 100 }) + l.html + cap.html }
}

export function register(c) {
  c.add('store', () => c.emit('store/play_feature_graphic_1024x500.png', { ...feature('light'), group: 'store', use: 'Google Play feature graphic' }))
  c.add('store', () => c.emit('store/play_icon_512.png', { ...playIcon(), group: 'store', use: 'Google Play hi-res icon (opaque, full bleed)' }))
  const sets = [
    ['store/appstore_67_{k}_1290x2796.png', 1290, 2796, false, 'App Store 6.7in screenshot backdrop'],
    ['store/appstore_65_{k}_1284x2778.png', 1284, 2778, false, 'App Store 6.5in screenshot backdrop'],
    ['store/play_phone_{k}_1080x1920.png', 1080, 1920, false, 'Google Play phone screenshot']
  ]
  for (const [pat, W, H, tablet, use] of sets) {
    screenKinds.forEach((k, i) => c.add('store', () => c.emit(pat.replace('{k}', `${i + 1}_${k}`), { W, H, theme: 'light', body: storeShot({ W, H, kind: k, seed: 3 + i }), group: 'store', use })))
  }
  const tabs = [
    ['store/play_tablet7_{k}_1200x1920.png', 1200, 1920, 'Google Play 7in tablet screenshot'],
    ['store/play_tablet10_{k}_1600x2560.png', 1600, 2560, 'Google Play 10in tablet screenshot']
  ]
  for (const [pat, W, H, use] of tabs) {
    ;['discover', 'dashboard'].forEach((k, i) => c.add('store', () => c.emit(pat.replace('{k}', `${i + 1}_${k}`), { W, H, theme: 'light', body: storeShot({ W, H, kind: k, tablet: true, seed: 9 + i }), group: 'store', use })))
  }
  c.add('store', () => c.emit('store/appstore_preview_poster_light_1290x2796.png', { ...poster('light'), group: 'store', use: 'App Store preview video poster frame' }))
  c.add('store', () => c.emit('store/appstore_preview_poster_dark_1290x2796.png', { ...poster('dark'), group: 'store', use: 'App Store preview video poster frame (dark)' }))
}

export default {
  id: 'K_store_feature',
  width: 1024,
  height: 500,
  duration: 1,
  build({ theme }) {
    const f = feature(theme)
    return doc({ width: f.W, height: f.H, theme, body: f.body })
  }
}
