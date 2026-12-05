import { logo } from '../lib/tokens.mjs'
import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, glassCard } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

export default {
  id: 'D-lower_third',
  width: 1920,
  height: 1080,
  duration: 3,
  build({ theme }) {
    const wm = wordmark({ layout: 'single', theme, pad: 0.03 })
    const tw = 520
    const th = Math.round((tw * wm.height) / wm.width)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const inner = abs(logoMark({ variant: 'colour', size: 116 }), { x: 28, y: 17, cls: 'lmk' }) + abs(svg, { x: 170, y: (150 - th) / 2 + 4, cls: 'lwm' }) + ornamentEl('sparkle4', { x: 740, y: 46, size: 48, color: logo.star, cls: 'lsp' })
    const card = glassCard({ x: 0, y: 0, w: 820, h: 150, r: 75, theme, inner, cls: 'lt' })
    return doc({ width: 1920, height: 1080, theme, transparent: true, body: abs(card, { x: 120, y: 810, w: 820, h: 150, cls: 'ltw' }) })
  },
  timeline(VP, tl) {
    const w = document.querySelector('.ltw')
    tl.add(w, [{ translate: '-160px 0', opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, offset: 0.2 }, { translate: '0 0', opacity: 1, clipPath: 'inset(0 0% 0 0)' }], { at: 0.15, dur: 0.7, easing: VP.css.out })
    VP.popIn(tl, document.querySelector('.lmk'), { at: 0.55, dur: 0.55, easing: VP.css.backBig, rot: -60 })
    VP.slide(tl, document.querySelector('.lwm'), { at: 0.65, dur: 0.6, from: 'left', dist: 40 })
    VP.popIn(tl, document.querySelector('.lsp'), { at: 1.2, dur: 0.5, rot: -90 })
    VP.twinkle(tl, document.querySelector('.lsp'), { at: 1.7, period: 0.8, min: 0.4 })
    tl.add(w, [{ translate: '0 0', opacity: 1 }, { translate: '-120px 0', opacity: 0 }], { at: 2.5, dur: 0.45, easing: VP.css.in })
  }
}
