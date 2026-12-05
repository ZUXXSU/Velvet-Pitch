import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, backdrop, rng } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1080
const H = 1920

export default {
  id: 'D-sting_vertical',
  width: W,
  height: H,
  duration: 5,
  build({ theme }) {
    const mk = logoMark({ variant: 'colour', size: 520, write: true })
    const wm = wordmark({ layout: 'two', theme, write: true, pad: 0.05 })
    const th = 560
    const tw = Math.round((th * wm.width) / wm.height)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const r = rng(23)
    const names = ['heart', 'sparkle4', 'bow', 'pearl', 'glitter', 'flower', 'coin', 'heart', 'sparkle4', 'ribbonCurl', 'pearl', 'crown', 'sparkle4', 'bow', 'coin', 'flower']
    let orn = ''
    names.forEach((n, i) => {
      const a = (i / names.length) * Math.PI * 2 + r() * 0.25
      const x = W / 2 + Math.cos(a) * (380 + r() * 120)
      const y = 960 + Math.sin(a) * (700 + r() * 140)
      const size = 80 + r() * 60
      orn += ornamentEl(n, { x: Math.max(70, Math.min(W - 70, x)), y: Math.max(70, Math.min(H - 70, y)), size, clay: n !== 'glitter' && n !== 'ribbonCurl', color: ['#FF4D9D', '#FFFFFF', '#B79CFF', '#F2C46D', '#FF8DC2'][i % 5], seed: i + 3, cls: 'bo' })
    })
    const body = backdrop({ theme, width: W, height: H, glitter: 40, bokeh: 8, seed: 6 }) + orn + abs(mk, { x: 280, y: 700, w: 520, h: 520, cls: 'mark' }) + abs(svg, { x: (W - tw) / 2, y: 1000, cls: 'wm' })
    return doc({ width: W, height: H, theme, body, css: '.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}' })
  },
  timeline(VP, tl) {
    const mark = document.querySelector('.mark')
    VP.popIn(tl, mark.querySelector('.mk-disc'), { at: 0.15, dur: 0.7, easing: VP.css.back })
    VP.strokeDraw(tl, mark.querySelector('.mk-v'), { at: 0.8, dur: 0.8, tail: 0.5 })
    const star = mark.querySelector('.mk-star')
    VP.popIn(tl, star, { at: 1.55, dur: 0.6, easing: VP.css.backBig, rot: -120 })
    VP.twinkle(tl, star, { at: 2.2, period: 1.2, min: 0.55, scaleMin: 0.8, inner: false })
    Array.from(document.querySelectorAll('.bo')).forEach((el, i) => {
      VP.burstFromCentre(tl, el, { at: 1.7 + i * 0.018, dur: 0.9, origin: { x: 540, y: 960 }, rot: i % 2 ? 160 : -160, amp: 9 + (i % 4) * 3, period: 2.5 + (i % 3) * 0.5, phase: i * 0.13, twinkle: 2 })
    })
    tl.add(mark, [{ translate: '0 0', scale: 1 }, { translate: '0 -330px', scale: 0.72 }], { at: 2.55, dur: 0.8, easing: VP.css.inOut })
    VP.writeOn(tl, document.querySelector('.wm'), { at: 3.0, dur: 1.5, tail: 0.4 })
  }
}
