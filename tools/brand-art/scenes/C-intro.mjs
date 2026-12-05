import { doc, backdrop, abs, text } from '../lib/layout.mjs'
import { logoMark, wordmark } from '../lib/glyphs.mjs'
import { cssC, orn, headline, flourish, slideStage, slideSpecs, logoBadge, helperScript } from '../lib/ext-C.mjs'

const W = 1080
const H = 1920
const sets = { creator: ['creator_1', 'creator_2', 'creator_3'], brand: ['brand_1', 'brand_2', 'brand_3'] }
const S = 0.9

function title(id, w, theme) {
  const wm = wordmark({ layout: 'single', theme, write: true, pad: 0.05, id })
  const th = Math.round((w * wm.height) / wm.width)
  return { svg: wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${w}" height="${th}"`), h: th }
}

export default {
  id: 'C-intro',
  width: W,
  height: H,
  duration: 12,
  stillT: 0,
  build({ theme, variant = 'creator' }) {
    let b = backdrop({ theme, width: W, height: H, glitter: 44, bokeh: 6, seed: 81 })
    const edge = [['heart', 90, 300, 130, '#FF4D9D'], ['bow', 980, 420, 150, '#FF8DC2'], ['sparkle4', 960, 220, 90, '#F2C46D'], ['pearl', 80, 1560, 90, '#FFFFFF'], ['heart', 990, 1500, 120, '#FF8DC2'], ['star5', 120, 1380, 80, '#F2C46D'], ['bow', 90, 640, 120, '#FF4D9D'], ['coin', 990, 1720, 90, '#F2C46D'], ['sparkle4', 540, 120, 80, '#FFFFFF'], ['sparkle4', 520, 1800, 80, '#F2C46D']]
    edge.forEach(([n, x, y, s, c], i) => {
      b += orn(n, { x, y, size: s, color: c, rot: i % 2 ? 12 : -12, cls: n === 'sparkle4' ? 'tw' : '', fl: { amp: 12, k: 1, ph: i * 0.11, tilt: 4 } })
    })
    const t0 = title('wA', 820, theme)
    b += `<div class="abs s0" style="inset:0">${logoBadge(logoMark({ variant: 'colour', size: 420, id: 'mkA' }), 420, { x: 330, y: 600, cls: 'mkA' })}${abs(t0.svg, { x: 130, y: 1090, cls: 'wmA' })}</div>`
    sets[variant].forEach((key, i) => {
      const sp = slideSpecs[key]
      const lines = sp.hl.split('<br>').map((l, j) => headline(l, { x: 0, y: 470 + j * 135, w: W, size: 122, align: 'center', cls: `ln l${i}` })).join('')
      b += `<div class="abs sc sc${i}" style="inset:0">${lines}${flourish(sp.fl, { x: 0, y: 770, w: W, size: 84, align: 'center', cls: `fo fo${i}` })}${slideStage(key, theme, { x: (W - 720 * S) / 2, y: 930, s: S, tag: `g${i}` })}</div>`
    })
    const t1 = title('wB', 820, theme)
    b += `<div class="abs se" style="inset:0">${logoBadge(logoMark({ variant: 'colour', size: 340, id: 'mkB' }), 340, { x: 370, y: 640, cls: 'mkB' })}${abs(t1.svg, { x: 130, y: 1010, cls: 'wmB' })}${text('Creators × brands, beautifully.', { x: 90, y: 1260, w: 900, size: 62, font: 'display', italic: true, weight: 500, align: 'center', cls: 'tag', color: '#D6277F' })}</div>`
    return doc({ width: W, height: H, theme, body: b + helperScript(), css: cssC(theme) })
  },
  timeline(VP, tl, ctx) {
    const CX = window.CX
    const q = s => document.querySelector(s)
    const qa = s => Array.from(document.querySelectorAll(s))
    CX.ambient(VP, tl, ctx)
    const back = VP.css.back
    const pop = (el, at, dur = 0.6) => tl.add(el, [{ scale: 0.82, translate: '0 70px', opacity: 0 }, { opacity: 1, offset: 0.3 }, { scale: 1, translate: '0 0', opacity: 1 }], { at, dur, easing: back })
    tl.add(q('.mkA'), [{ scale: 1 }, { scale: 1.12, offset: 0.4 }, { scale: 1 }], { at: 0.1, dur: 0.8, easing: VP.css.inOut })
    VP.twinkle(tl, q('.mkA .mk-star'), { at: 0.9, period: 1.2, min: 0.6, scaleMin: 0.85, inner: false })
    VP.writeOn(tl, q('.wmA'), { at: 0.6, dur: 1.7, tail: 0.4 })
    CX.leave(VP, tl, q('.s0'), 2.45, 0.4)
    const win = [[2.5, 'pop'], [5.0, 'circle'], [7.4, 'wipe']]
    win.forEach(([at, kind], i) => {
      const sc = q(`.sc${i}`)
      CX.enter(VP, tl, sc, kind, at, 0.7)
      qa(`.l${i}`).forEach((l, j) => tl.add(l, [{ translate: '0 60px', opacity: 0, scale: 0.9 }, { opacity: 1, offset: 0.3 }, { translate: '0 0', opacity: 1, scale: 1 }], { at: at + 0.35 + j * 0.15, dur: 0.6, easing: back }))
      tl.add(q(`.fo${i}`), [{ opacity: 0 }, { opacity: 1 }], { at: at + 0.8, dur: 0.5 })
      qa(`.st.g${i}`).forEach((el, j) => pop(el, at + 0.6 + j * 0.2, 0.7))
      qa(`.on.g${i}`).forEach((el, j) => VP.popIn(tl, el, { at: at + 0.9 + j * 0.08, dur: 0.6, easing: VP.css.backBig }))
      if (i < 2) CX.leave(VP, tl, sc, win[i + 1][0] - 0.1, 0.4)
      else CX.leave(VP, tl, sc, 9.75, 0.4)
    })
    const mk = q('.mkB')
    tl.add(mk, [{ scale: 0, opacity: 0 }, { opacity: 1, offset: 0.2 }, { scale: 1, opacity: 1 }], { at: 9.9, dur: 0.8, easing: VP.css.backBig })
    VP.twinkle(tl, q('.mkB .mk-star'), { at: 10.8, period: 1.2, min: 0.6, scaleMin: 0.85, inner: false })
    tl.add(q('.se'), [{ opacity: 0 }, { opacity: 1 }], { at: 9.85, dur: 0.3 })
    VP.writeOn(tl, q('.wmB'), { at: 10.3, dur: 1.2, tail: 0.3 })
    VP.kineticText(tl, q('.tag'), { at: 10.9, stagger: 0.12, dur: 0.5 })
  }
}
