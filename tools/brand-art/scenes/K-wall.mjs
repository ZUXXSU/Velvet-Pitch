import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { doc, backdrop, lkAt, mkAt, deco, getTheme, ornamentEl, tileSvg, OUT, produced, glassCard, gradientText } from '../lib/ext-K.mjs'

function phoneWall(theme, withMark) {
  const W = 1290
  const H = 2796
  const avoid = { x: 120, y: 0.12 * H, w: W - 240, h: 0.2 * H + (withMark ? 0.2 * H : 0) }
  const glow = `<div class="abs" style="left:${W / 2 - 560}px;top:${H * 0.42 - 560}px;width:1120px;height:1120px;border-radius:50%;background:radial-gradient(circle,rgba(214,39,127,${theme === 'dark' ? 0.4 : 0.3}),rgba(214,39,127,0) 68%)"></div>`
  return backdrop({ theme, width: W, height: H, glitter: 70, bokeh: 9, seed: 33 }) + (withMark ? glow : '') + deco({ W, H, theme, seed: withMark ? 71 : 72, avoid: { x: 180, y: H * 0.32, w: W - 360, h: H * 0.22 }, n: withMark ? 16 : 22, min: 100, max: withMark ? 220 : 280, margin: 110 }) + (withMark ? mkAt('colour', 560, W / 2, H * 0.42) : '')
}

function deskWall(theme, mode) {
  const W = 3840
  const H = 2160
  const base = backdrop({ theme, width: W, height: H, glitter: 120, bokeh: 12, seed: 44 })
  if (mode === 'pattern') {
    const svg = tileSvg('hearts')
    const uri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
    const tiles = `<div class="abs" style="inset:0;background:url(${uri}) 0 0/800px 800px;opacity:.9"></div>`
    const card = `<div class="abs" style="left:${W / 2 - 560}px;top:${H / 2 - 560}px;width:1120px;height:1120px;border-radius:50%;background:rgba(255,255,255,.8);box-shadow:0 40px 120px rgba(214,39,127,.3)"></div>`
    return tiles + card + mkAt('colour', 820, W / 2, H / 2)
  }
  const l = lkAt('horizontal', 'colour', theme, { x: W / 2, y: H / 2 - 190, w: 1700, cx: true })
  return base + deco({ W, H, theme, seed: mode === 'dark' ? 81 : 82, avoid: { x: W / 2 - 1100, y: H / 2 - 420, w: 2200, h: 840 }, n: 16, min: 160, max: 380, margin: 150 }) + l.html
}

export function register(c) {
  const E = (rel, o) => c.add('wall', () => c.emit(rel, { group: 'wall', ...o }))
  for (const th of ['light', 'dark']) for (const m of [true, false]) E(`wallpapers/phone_wallpaper_${th}_${m ? 'mark' : 'plain'}_1290x2796.png`, { W: 1290, H: 2796, theme: th, body: phoneWall(th, m), use: `Phone wallpaper, ${th}, ${m ? 'with mark' : 'ornaments only'}` })
  E('wallpapers/desktop_wallpaper_light_3840x2160.png', { W: 3840, H: 2160, body: deskWall('light', 'light'), use: 'Desktop wallpaper with lockup, light' })
  E('wallpapers/desktop_wallpaper_dark_3840x2160.png', { W: 3840, H: 2160, theme: 'dark', body: deskWall('dark', 'dark'), use: 'Desktop wallpaper with lockup, dark' })
  E('wallpapers/desktop_wallpaper_pattern_3840x2160.png', { W: 3840, H: 2160, body: deskWall('light', 'pattern'), use: 'Desktop wallpaper, hearts pattern with mark' })
  const kinds = [['hearts', 'hearts and sparkles'], ['bows', 'bows and pearls'], ['monogram', 'monogram V repeat'], ['glitter', 'glitter']]
  for (const [k, label] of kinds) {
    const tk = k === 'monogram' ? 'mono' : k
    const svg = tileSvg(tk)
    c.add('wall', async () => {
      const f = join(OUT, 'patterns', `pattern_${k}_tile_1024.svg`)
      mkdirSync(dirname(f), { recursive: true })
      writeFileSync(f, svg)
      produced.push({ rel: `patterns/pattern_${k}_tile_1024.svg`, w: 1024, h: 1024, bytes: 0, transparent: false, group: 'wall', use: `Seamless tile, ${label}, vector` })
    })
    E(`patterns/pattern_${k}_tile_1024.png`, { W: 1024, H: 1024, body: `<div class="abs" style="inset:0">${svg.replace(/^<svg([^>]*?) width="1024" height="1024"/, '<svg$1 width="1024" height="1024"')}</div>`, use: `Seamless tile, ${label}, raster` })
    const uri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
    E(`patterns/pattern_${k}_preview_1920x1080.png`, { W: 1920, H: 1080, body: `<div class="abs" style="inset:0;background:url(${uri}) 0 0/512px 512px"></div>`, use: `Tiled preview of the ${label} pattern at 512 px per tile` })
  }
}

export default {
  id: 'K_wall_phone',
  width: 1290,
  height: 2796,
  duration: 1,
  build({ theme }) {
    return doc({ width: 1290, height: 2796, theme, body: phoneWall(theme, true) })
  }
}
