import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, text, glassCard, backdrop } from '../lib/layout.mjs'
import { theme as getTheme } from '../lib/tokens.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

const W = 1200
const H = 630

export default {
  id: 'D-og',
  width: W,
  height: H,
  duration: 1,
  build({ theme }) {
    const p = getTheme(theme)
    const wm = wordmark({ layout: 'single', theme, pad: 0.03 })
    const tw = 640
    const th = Math.round((tw * wm.height) / wm.width)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const card = glassCard({ x: 70, y: 70, w: 1060, h: 490, r: 52, theme })
    const orn = [['heart', 120, 120, 110, '#FF4D9D'], ['bow', 1080, 110, 130, '#FF8DC2'], ['sparkle4', 1110, 520, 90, '#B79CFF'], ['pearl', 100, 540, 80, '#FFFFFF'], ['coin', 1010, 60, 70, '#F2C46D'], ['sparkle4', 600, 60, 60, '#FFFFFF']].map(([n, x, y, s, c], i) => ornamentEl(n, { x, y, size: s, color: c, clay: n !== 'sparkle4', seed: i + 3, rot: (i - 2) * 8 })).join('')
    const body = backdrop({ theme, width: W, height: H, glitter: 36, bokeh: 4, seed: 9 }) + card + abs(logoMark({ variant: 'colour', size: 250 }), { x: 130, y: 190, w: 250, h: 250 }) + abs(svg, { x: 420, y: 210 }) + text('Creators × brands, beautifully.', { font: 'display', size: 42, italic: true, weight: 500, color: p.ink, x: 430, y: 210 + th + 24, w: 640, theme }) + orn
    return doc({ width: W, height: H, theme, body })
  }
}
