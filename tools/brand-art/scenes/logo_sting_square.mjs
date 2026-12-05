import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, backdrop, rng } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const S = 1080

export default {
  id: 'logo_sting_square',
  width: S,
  height: S,
  duration: 5,
  build({ theme }) {
    const mk = logoMark({ variant: 'colour', size: 460, write: true })
    const wm = wordmark({ layout: 'two', theme, write: true, pad: 0.05 })
    const th = 520
    const tw = Math.round((th * wm.width) / wm.height)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const r = rng(11)
    const names = ['heart', 'sparkle4', 'bow', 'pearl', 'glitter', 'flower', 'coin', 'heart', 'sparkle4', 'ribbonCurl', 'pearl', 'crown', 'glitter', 'sparkle4']
    let orn = ''
    names.forEach((n, i) => {
      const a = (i / names.length) * Math.PI * 2 + r() * 0.25
      const rad = 400 + r() * 100
      const size = 70 + r() * 50
      const x = S / 2 + Math.cos(a) * rad
      const y = S / 2 + Math.sin(a) * rad * 0.98
      orn += ornamentEl(n, { x: Math.max(60, Math.min(S - 60, x)), y: Math.max(60, Math.min(S - 60, y)), size, clay: n !== 'glitter' && n !== 'ribbonCurl', color: ['#FF4D9D', '#FFFFFF', '#B79CFF', '#F2C46D', '#FF8DC2'][i % 5], seed: i + 3, cls: 'bo', style: `--i:${i}` })
    })
    const body = backdrop({ theme, width: S, height: S, glitter: 26, bokeh: 6, seed: 5 }) + orn + abs(abs(mk, { x: 0, y: 0 }), { x: S / 2 - 230, y: S / 2 - 230, cls: 'mark', w: 460, h: 460 }) + abs(svg, { x: (S - tw) / 2, y: 470, cls: 'wm' })
    return doc({ width: S, height: S, theme, body, css: '.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}.mark{transform-origin:center}' })
  },
  timeline(VP, tl) {
    const mark = document.querySelector('.mark')
    VP.popIn(tl, mark.querySelector('.mk-disc'), { at: 0.15, dur: 0.7, easing: VP.css.back })
    VP.strokeDraw(tl, mark.querySelector('.mk-v'), { at: 0.8, dur: 0.8, tail: 0.5 })
    const star = mark.querySelector('.mk-star')
    star.style.opacity = '1'
    VP.popIn(tl, star, { at: 1.55, dur: 0.6, easing: VP.css.backBig, rot: -120 })
    VP.twinkle(tl, star, { at: 2.2, period: 1.2, min: 0.55, scaleMin: 0.8, inner: false })
    const ors = Array.from(document.querySelectorAll('.bo'))
    ors.forEach((el, i) => {
      VP.burstFromCentre(tl, el, { at: 1.7 + i * 0.018, dur: 0.9, origin: { x: 540, y: 540 }, rot: i % 2 ? 160 : -160, amp: 9 + (i % 4) * 3, period: 2.5 + (i % 3) * 0.5, phase: i * 0.13, twinkle: 2 })
    })
    tl.add(mark, [{ translate: '0 0', scale: 1 }, { translate: '0 -230px', scale: 0.72 }], { at: 2.55, dur: 0.8, easing: VP.css.inOut })
    VP.writeOn(tl, document.querySelector('.wm'), { at: 3.0, dur: 1.5, tail: 0.4 })
  }
}
