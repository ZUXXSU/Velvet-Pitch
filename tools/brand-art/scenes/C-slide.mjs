import { doc, backdrop } from '../lib/layout.mjs'
import { cssC, headline, flourish, slideStage, slideSpecs, helperScript } from '../lib/ext-C.mjs'

const W = 1080
const H = 1350
const layout = { creator_1: [600, 0.96], creator_2: [610, 0.96], creator_3: [620, 0.96], brand_1: [590, 0.9], brand_2: [600, 0.95], brand_3: [560, 0.88] }

export default {
  id: 'C-slide',
  width: W,
  height: H,
  duration: 1,
  stillT: 0,
  build({ theme, variant = 'creator_1' }) {
    const [y, s] = layout[variant]
    const x = (W - 720 * s) / 2
    const sp = slideSpecs[variant]
    const body = backdrop({ theme, width: W, height: H, glitter: 26, bokeh: 4, seed: 12 }) + headline(sp.hl, { x: 96, y: 130, w: 900, size: 112 }) + flourish(sp.fl, { x: 100, y: 392, w: 880, size: 80 }) + slideStage(variant, theme, { x, y, s }) + helperScript()
    return doc({ width: W, height: H, theme, body, css: cssC(theme) })
  },
  timeline(VP, tl, ctx) {
    window.CX.ambient(VP, tl, ctx)
  }
}
