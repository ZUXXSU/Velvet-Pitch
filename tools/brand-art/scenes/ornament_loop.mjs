import { doc, backdrop } from '../lib/layout.mjs'
import { ornamentEl, scatter } from '../lib/ornaments.mjs'

const W = 1080
const H = 1920

export default {
  id: 'ornament_loop',
  width: W,
  height: H,
  duration: 6,
  loop: true,
  build({ theme }) {
    const items = scatter({ seed: 21, n: 24, width: W, height: H, min: 70, max: 190, margin: 70 })
    const body = backdrop({ theme, width: W, height: H, glitter: 60, bokeh: 9, seed: 9, grain: true }) + items.map((o, i) => ornamentEl(o.name, { ...o, cls: 'fl', style: `--i:${i}` })).join('')
    return doc({ width: W, height: H, theme, body })
  },
  timeline(VP, tl) {
    const periods = [6, 3, 2]
    document.querySelectorAll('.fl').forEach((el, i) => {
      VP.floatLoop(tl, el, { amp: 14 + (i % 5) * 5, period: periods[i % 3], phase: (i * 0.173) % 1, tilt: 3 + (i % 3) * 2 })
      if (i % 2 === 0) VP.twinkle(tl, el, { period: i % 4 === 0 ? 3 : 2, phase: (i * 0.29) % 1, min: 0.7, scaleMin: 0.9 })
      if (i % 7 === 3) tl.add(el.firstElementChild, [{ rotate: '0deg' }, { rotate: '360deg' }], { dur: 6, iterations: Infinity, easing: 'linear' })
    })
    document.querySelectorAll('.glit').forEach((el, i) => VP.twinkle(tl, el, { period: i % 2 ? 2 : 3, phase: (i * 0.37) % 1, min: 0.1, scaleMin: 0.4, inner: false }))
    document.querySelectorAll('.bokeh').forEach((el, i) => VP.orbit(tl, el, { rx: 30 + (i % 3) * 20, ry: 40, period: 6, phase: (i * 0.21) % 1 }))
  }
}
