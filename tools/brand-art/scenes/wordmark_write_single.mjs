import { wordmark } from '../lib/glyphs.mjs'
import { doc, abs } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1920
const H = 1080

export default {
  id: 'wordmark_write_single',
  width: W,
  height: H,
  duration: 4,
  build({ theme, ink = 'colour' }) {
    const fill = ink === 'white' ? '#FFFFFF' : 'gradient'
    const wm = wordmark({ layout: 'single', fill, theme, write: true, underline: true, pad: 0.04 })
    const sw = 1760
    const sh = Math.round((sw * wm.height) / wm.width)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${sw}" height="${sh}"`)
    const x = (W - sw) / 2
    const y = (H - sh) / 2
    const body = abs(svg, { x, y, cls: 'wm' }) + ornamentEl('sparkle4', { x: x + sw * 0.935, y: y + sh * 0.2, size: 90, color: ink === 'white' ? '#FFFFFF' : '#FF40FF', cls: 'sp1' }) + ornamentEl('sparkle4', { x: x + sw * 0.055, y: y + sh * 0.72, size: 56, color: ink === 'white' ? '#FFFFFF' : '#FFA6FF', cls: 'sp2' })
    return doc({ width: W, height: H, theme, body, transparent: true })
  },
  timeline(VP, tl) {
    const root = document.querySelector('.wm')
    VP.writeOn(tl, root, { at: 0.25, dur: 2.5, tail: 0.5 })
    VP.strokeDraw(tl, root.querySelector('.swoosh'), { at: 2.85, dur: 0.6, fillAfter: false, tail: 0.1 })
    const s1 = document.querySelector('.sp1')
    const s2 = document.querySelector('.sp2')
    VP.popIn(tl, s1, { at: 3.0, dur: 0.6, rot: -90 })
    VP.popIn(tl, s2, { at: 3.25, dur: 0.6, rot: 90 })
    VP.twinkle(tl, s1, { at: 3.6, period: 1, min: 0.5 })
    VP.twinkle(tl, s2, { at: 3.6, period: 1, phase: 0.5, min: 0.5 })
  }
}
