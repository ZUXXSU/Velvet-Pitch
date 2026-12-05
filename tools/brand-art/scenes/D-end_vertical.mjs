import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, text, backdrop, rng } from '../lib/layout.mjs'
import { theme as getTheme } from '../lib/tokens.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1080
const H = 1920

export default {
  id: 'D-end_vertical',
  width: W,
  height: H,
  duration: 4,
  build({ theme }) {
    const p = getTheme(theme)
    const wm = wordmark({ layout: 'two', theme, write: true, pad: 0.05 })
    const th = 520
    const tw = Math.round((th * wm.width) / wm.height)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const r = rng(41)
    const names = ['heart', 'sparkle4', 'bow', 'pearl', 'flower', 'coin', 'heart', 'sparkle4', 'pearl', 'crown']
    let orn = ''
    names.forEach((n, i) => {
      const left = i % 2 === 0
      const x = left ? 110 + r() * 150 : W - 110 - r() * 150
      const y = 160 + (i / names.length) * 1600 + r() * 60
      orn += ornamentEl(n, { x, y, size: 90 + r() * 60, clay: n !== 'sparkle4', color: ['#FF4D9D', '#FFFFFF', '#B79CFF', '#F2C46D', '#FF8DC2'][i % 5], seed: i + 5, cls: 'eo' })
    })
    const body = backdrop({ theme, width: W, height: H, glitter: 40, bokeh: 8, seed: 12 }) + orn + abs(logoMark({ variant: 'colour', size: 380 }), { x: 350, y: 500, w: 380, h: 380, cls: 'emark' }) + abs(svg, { x: (W - tw) / 2, y: 930, cls: 'ewm' }) + text('Creators × brands,<br>beautifully.', { font: 'display', size: 52, italic: true, weight: 500, color: p.ink, x: 0, y: 1500, w: W, align: 'center', theme, cls: 'etag' })
    return doc({ width: W, height: H, theme, body })
  },
  timeline(VP, tl) {
    VP.popIn(tl, document.querySelector('.emark'), { at: 0.2, dur: 0.7, easing: VP.css.backBig, rot: -40 })
    VP.writeOn(tl, document.querySelector('.ewm'), { at: 0.9, dur: 1.6, tail: 0.4 })
    VP.slide(tl, document.querySelector('.etag'), { at: 2.6, dur: 0.6, from: 'up', dist: 20 })
    Array.from(document.querySelectorAll('.eo')).forEach((el, i) => {
      VP.popIn(tl, el, { at: 0.5 + i * 0.12, dur: 0.6 })
      VP.floatLoop(tl, el, { at: 1.2 + i * 0.12, amp: 12, period: 2, phase: i * 0.13 })
    })
    Array.from(document.querySelectorAll('.glit')).forEach((g, i) => VP.twinkle(tl, g, { at: 0, period: 1 + (i % 4) * 0.5, phase: (i * 0.173) % 1, min: 0.25 }))
  }
}
