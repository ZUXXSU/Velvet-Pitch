import { logo, logoColors } from '../lib/tokens.mjs'
import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, text } from '../lib/layout.mjs'
import { theme as getTheme } from '../lib/tokens.mjs'
import { splashDecor } from '../lib/ext-D.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1290
const H = 2796

export default {
  id: 'D-splash',
  width: W,
  height: H,
  duration: 3,
  build({ theme }) {
    const p = getTheme(theme)
    const dark = theme === 'dark'
    const wm = wordmark({ layout: 'single', theme, write: true, underline: true, pad: 0.04 })
    const tw = 1090
    const th = Math.round((tw * wm.height) / wm.width)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const mark = logoMark({ variant: 'colour', size: 600, write: true })
    const ring = dark ? `<div class="abs mring" style="left:-26px;top:-26px;width:652px;height:652px;border-radius:50%;border:9px solid ${logoColors.dark.ring}"></div>` : ''
    const tag = text('Creators × brands, beautifully.', { font: 'display', size: 54, weight: 500, italic: true, color: p.ink, x: 0, y: 1770, w: W, align: 'center', theme, cls: 'tag' })
    const body = splashDecor({ theme, width: W, height: H }) + abs(ring + mark, { x: 345, y: 1098, w: 600, h: 600, cls: 'mark' }) + abs(svg, { x: (W - tw) / 2, y: 1420, cls: 'wm' }) + tag + ornamentEl('sparkle4', { x: 1010, y: 1385, size: 96, color: logo.star, cls: 'fin' })
    return doc({ width: W, height: H, theme, body, css: '.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}.mark svg{display:block}' })
  },
  timeline(VP, tl) {
    const mark = document.querySelector('.mark')
    const disc = mark.querySelector('.mk-disc')
    VP.popIn(tl, disc, { at: 0.05, dur: 0.4, easing: VP.css.back })
    const rg = mark.querySelector('.mring')
    if (rg) VP.popIn(tl, rg, { at: 0.05, dur: 0.45, easing: VP.css.back })
    VP.strokeDraw(tl, mark.querySelector('.mk-v'), { at: 0.28, dur: 0.45, tail: 0.2 })
    const star = mark.querySelector('.mk-star')
    VP.popIn(tl, star, { at: 0.62, dur: 0.38, easing: VP.css.backBig, rot: -120 })
    VP.twinkle(tl, star, { at: 1.1, period: 1.2, min: 0.6, scaleMin: 0.85, inner: false })
    const ors = Array.from(document.querySelectorAll('.spo'))
    ors.forEach((el, i) => {
      VP.burstFromCentre(tl, el, { at: 0.7 + i * 0.022, dur: 0.6, origin: { x: 645, y: 1398 }, rot: i % 2 ? 160 : -160, amp: 10 + (i % 4) * 3, period: 3, phase: i * 0.13, twinkle: 1.5 })
    })
    tl.add(mark, [{ translate: '0 0', scale: 1 }, { translate: '0 -340px', scale: 0.62 }], { at: 0.95, dur: 0.45, easing: VP.css.inOut })
    const wm = document.querySelector('.wm')
    VP.writeOn(tl, wm, { at: 1.1, dur: 0.85, tail: 0.25 })
    VP.strokeDraw(tl, wm.querySelector('.swoosh'), { at: 1.9, dur: 0.4, fillAfter: false, tail: 0.1 })
    VP.slide(tl, document.querySelector('.tag'), { at: 2.05, dur: 0.4, from: 'up', dist: 14 })
    VP.popIn(tl, document.querySelector('.fin'), { at: 2.3, dur: 0.4, rot: -90 })
    Array.from(document.querySelectorAll('.glit')).forEach((g, i) => VP.twinkle(tl, g, { at: 0, period: 1 + (i % 4) * 0.4, phase: (i * 0.173) % 1, min: 0.25 }))
  }
}
