import { doc, backdrop, text, stickers, stickerDoc } from '../lib/ext-K.mjs'

function sheet() {
  const cols = 6
  const cell = 300
  const W = cols * cell
  const rows = Math.ceil(stickers.length / cols)
  const H = rows * cell
  const k = (cell - 20) / 512
  const items = stickers.map(([n], i) => `<div class="abs" style="left:${(i % cols) * cell + 10}px;top:${Math.floor(i / cols) * cell + 10}px;width:512px;height:512px;transform:scale(${k});transform-origin:0 0">${stickerDoc(n)}</div>`).join('')
  return { W, H, body: backdrop({ theme: 'light', width: W, height: H, glitter: 30, glow: false, seed: 2 }) + items }
}

export function register(c) {
  stickers.forEach(([n], i) => c.add('stickers', () => c.emit(`stickers/sticker_${String(i + 1).padStart(2, '0')}_${n}_512.png`, { W: 512, H: 512, transparent: true, body: stickerDoc(n), group: 'stickers', use: `Transparent sticker: ${n.replace(/_/g, ' ')}` })))
  c.add('stickers', () => { const s = sheet(); return c.emit(`stickers/sticker_sheet_${s.W}x${s.H}.png`, { W: s.W, H: s.H, body: s.body, group: 'stickers', use: 'Combined sheet of all stickers on blush' }) })
}

export default {
  id: 'K_sticker_sheet',
  width: 1800,
  height: 1500,
  duration: 1,
  build({ theme }) {
    const s = sheet()
    return doc({ width: s.W, height: s.H, theme, body: s.body })
  }
}
