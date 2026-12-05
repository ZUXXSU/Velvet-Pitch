import { logoMark } from '../lib/glyphs.mjs'
import { doc, abs } from '../lib/layout.mjs'

export default {
  id: 'D-loading',
  width: 512,
  height: 512,
  duration: 2,
  loop: true,
  build() {
    return doc({ width: 512, height: 512, theme: 'light', transparent: true, body: abs(logoMark({ variant: 'colour', size: 400, write: true }), { x: 56, y: 56, w: 400, h: 400, cls: 'mark' }), css: '.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}' })
  },
  timeline(VP, tl) {
    const mark = document.querySelector('.mark')
    tl.add(mark.querySelector('.mk-disc'), [{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], { at: 0, dur: 2, iterations: Infinity, easing: VP.css.inOut })
    tl.add(mark.querySelector('.mk-v'), [
      { offset: 0, strokeDashoffset: 1, strokeOpacity: 0, fillOpacity: 0 },
      { offset: 0.02, strokeDashoffset: 0.98, strokeOpacity: 1, fillOpacity: 0 },
      { offset: 0.5, strokeDashoffset: 0, strokeOpacity: 1, fillOpacity: 0 },
      { offset: 0.62, strokeDashoffset: 0, strokeOpacity: 0, fillOpacity: 1 },
      { offset: 0.88, strokeDashoffset: 0, strokeOpacity: 0, fillOpacity: 1 },
      { offset: 1, strokeDashoffset: 1, strokeOpacity: 0, fillOpacity: 0 }
    ], { at: 0, dur: 2, iterations: Infinity, easing: 'linear' })
    VP.twinkle(tl, mark.querySelector('.mk-star'), { at: 0, period: 1, min: 0.5, scaleMin: 0.8, inner: false })
  }
}
