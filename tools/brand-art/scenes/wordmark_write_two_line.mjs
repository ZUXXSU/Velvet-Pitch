import { wordmark } from '../lib/glyphs.mjs'
import { doc, abs } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1920
const H = 1080

export default {
  id: 'wordmark_write_two_line',
  width: W,
  height: H,
  duration: 4,
  build({ theme, ink = 'colour' }) {
    const fill = ink === 'white' ? '#FFFFFF' : 'gradient'
    const wm = wordmark({ layout: 'two', fill, theme, write: true, pad: 0.05 })
    const sh = 960
    const sw = Math.round((sh * wm.width) / wm.height)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${sw}" height="${sh}"`)
    const x = (W - sw) / 2
    const y = (H - sh) / 2
    const body = abs(svg, { x, y, cls: 'wm' }) + ornamentEl('sparkle4', { x: x + sw * 0.9, y: y + sh * 0.62, size: 90, color: ink === 'white' ? '#FFFFFF' : '#FF40FF', cls: 'sp1' }) + ornamentEl('heart', { x: x + sw * 0.08, y: y + sh * 0.12, size: 60, color: ink === 'white' ? '#FFFFFF' : '#FF4D9D', cls: 'sp2' })
    return doc({ width: W, height: H, theme, body, transparent: true })
  },
  timeline(VP, tl) {
    const root = document.querySelector('.wm')
    VP.writeOn(tl, root, { at: 0.25, dur: 2.9, tail: 0.5 })
    const s1 = document.querySelector('.sp1')
    const s2 = document.querySelector('.sp2')
    VP.popIn(tl, s1, { at: 3.2, dur: 0.6, rot: -90 })
    VP.popIn(tl, s2, { at: 3.4, dur: 0.55, rot: 40 })
    VP.twinkle(tl, s1, { at: 3.8, period: 1, min: 0.5 })
    VP.twinkle(tl, s2, { at: 3.9, period: 1, phase: 0.5, min: 0.6 })
  }
}
