import { fontCss, families } from './fonts.mjs'
import { theme as getTheme, bgGradientCss } from './tokens.mjs'
import { rng, ease, wrap, pingPong, lerp, clamp } from './motion.mjs'
import { icon } from './icons.mjs'
import { ornamentSvg } from './ornaments.mjs'

export { rng, ease, wrap, pingPong, lerp, clamp }
export const fontFamilies = families

const f = n => Math.round(n * 100) / 100

export function doc({ width, height, theme = 'light', body = '', css = '', transparent = false, bg = null }) {
  const p = getTheme(theme)
  const back = transparent ? 'transparent' : bg || bgGradientCss(p)
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss()}
*{box-sizing:border-box}html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:${transparent ? 'transparent' : 'transparent'}}
body{font-family:${families.body};color:${p.onSurface};-webkit-font-smoothing:antialiased;position:relative}
#root{position:absolute;left:0;top:0;width:${width}px;height:${height}px;overflow:hidden;background:${back}}
.abs{position:absolute}
${css}</style></head><body><div id="root">${body}</div></body></html>`
}

export function abs(inner, { x = 0, y = 0, w = null, h = null, style = '', cls = '' } = {}) {
  return `<div class="abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;${w !== null ? `width:${f(w)}px;` : ''}${h !== null ? `height:${f(h)}px;` : ''}${style}">${inner}</div>`
}

export function text(str, { font = 'body', size = 32, weight = 500, color = null, italic = false, x = null, y = null, w = null, align = 'left', fit = false, lh = 1.15, ls = 0, style = '', cls = '', theme = 'light' } = {}) {
  const p = getTheme(theme)
  const pos = x !== null ? `position:absolute;left:${f(x)}px;top:${f(y)}px;` : ''
  const fam = families[font] || font
  const width = w !== null ? `width:${f(w)}px;` : ''
  const fitAttr = fit && w !== null ? ` data-fit="${f(w)}"` : ''
  return `<div class="${cls}"${fitAttr} style="${pos}${width}font-family:${fam};font-size:${size}px;font-weight:${weight};font-style:${italic ? 'italic' : 'normal'};color:${color || p.onSurface};text-align:${align};line-height:${lh};letter-spacing:${ls}px;${fit ? 'white-space:nowrap;' : ''}${style}">${str}</div>`
}

export function backdrop({ theme = 'light', width, height, seed = 7, glitter = 0, bokeh = 0, grain = false, glow = true, gradient = true } = {}) {
  const p = getTheme(theme)
  const r = rng(seed)
  let out = ''
  if (gradient) out += `<div class="abs" style="inset:0;background:${bgGradientCss(p)}"></div>`
  if (glow) out += `<div class="abs" style="left:${-width * 0.25}px;top:${-height * 0.15}px;width:${width * 1.2}px;height:${width * 1.2}px;background:radial-gradient(circle at center,${p.glow},transparent 62%)"></div>`
  for (let i = 0; i < bokeh; i++) {
    const s = 60 + r() * 220
    const col = [p.accent, p.lavender, '#FFFFFF', p.gold][Math.floor(r() * 4)]
    out += `<div class="abs bokeh" style="left:${f(r() * width - s / 2)}px;top:${f(r() * height - s / 2)}px;width:${f(s)}px;height:${f(s)}px;border-radius:50%;background:radial-gradient(circle,${col}55,${col}00 70%);opacity:${f(0.35 + r() * 0.45)}"></div>`
  }
  for (let i = 0; i < glitter; i++) {
    const s = 6 + r() * 16
    out += `<div class="abs glit" style="left:${f(r() * width)}px;top:${f(r() * height)}px;width:${f(s)}px;height:${f(s)}px">${ornamentSvg('glitter', { size: s, color: r() > 0.5 ? '#FFFFFF' : p.gold, seed: i + 1 })}</div>`
  }
  if (grain) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='3'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/></filter><rect width='220' height='220' filter='url(#n)' opacity='.35'/></svg>`
    out += `<div class="abs" style="inset:0;background:url(data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')});opacity:.5;mix-blend-mode:soft-light"></div>`
  }
  return out
}

export function glassCard({ x = 0, y = 0, w = 400, h = 240, r = 28, theme = 'light', inner = '', tint = null, style = '', cls = '', solid = false } = {}) {
  const p = getTheme(theme)
  const bg = solid ? p.surfaceSolid : tint || p.surface
  return `<div class="abs card ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(w)}px;height:${f(h)}px;border-radius:${r}px;background:${bg};backdrop-filter:blur(18px) saturate(1.3);border:1.5px solid ${p.mode === 'light' ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.08)'};box-shadow:${p.shadowCss};overflow:hidden;${style}">${inner}</div>`
}

export function pill({ label, x = null, y = null, w = 360, h = 96, theme = 'light', size = 34, style = '', cls = '', outline = false, icon: ic = null } = {}) {
  const p = getTheme(theme)
  const pos = x !== null ? `position:absolute;left:${f(x)}px;top:${f(y)}px;` : ''
  const bg = outline ? 'transparent' : `linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]})`
  const col = outline ? p.primary : p.onPrimary
  const sh = outline ? '' : `box-shadow:0 12px 30px ${p.shadow},inset 0 2px 0 rgba(255,255,255,.45);`
  const i = ic ? icon(ic, { size: size * 1.1, color: col, stroke: 2.2 }) : ''
  return `<div class="${cls}" style="${pos}width:${f(w)}px;height:${f(h)}px;border-radius:999px;background:${bg};${outline ? `border:3px solid ${p.primary};` : ''}${sh}display:flex;align-items:center;justify-content:center;gap:12px;font-family:${families.body};font-weight:700;font-size:${size}px;color:${col};${style}">${i}<span>${label}</span></div>`
}

export function chip({ label, theme = 'light', x = null, y = null, size = 26, active = false, color = null, style = '', cls = '' } = {}) {
  const p = getTheme(theme)
  const pos = x !== null ? `position:absolute;left:${f(x)}px;top:${f(y)}px;` : 'display:inline-flex;'
  const bg = active ? `linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]})` : color || p.chip
  const col = active ? p.onPrimary : p.ink
  return `<div class="${cls}" style="${pos}align-items:center;padding:${size * 0.35}px ${size * 0.85}px;border-radius:999px;background:${bg};color:${col};font-family:${families.body};font-weight:600;font-size:${size}px;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),0 4px 10px ${p.shadow};${style}">${label}</div>`
}

export function avatar({ size = 80, x = null, y = null, initial = '', ring = false, theme = 'light', seed = 1, style = '', cls = '' } = {}) {
  const p = getTheme(theme)
  const r = rng(seed)
  const hues = [['#FFB3D1', '#FF8DC2'], ['#E3D5FF', '#B79CFF'], ['#FFE3A8', '#F2C46D'], ['#FFD0E4', '#FF4D9D']]
  const [a, b] = hues[Math.floor(r() * hues.length)]
  const pos = x !== null ? `position:absolute;left:${f(x)}px;top:${f(y)}px;` : 'display:inline-block;'
  const ringCss = ring ? `padding:${size * 0.06}px;background:linear-gradient(135deg,${p.accent},${p.gold});` : ''
  const inner = `<div style="width:100%;height:100%;border-radius:50%;background:linear-gradient(145deg,${a},${b});display:flex;align-items:center;justify-content:center;font-family:${families.display};font-weight:600;font-size:${size * 0.42}px;color:#fff;overflow:hidden;position:relative">${initial || `<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="40" r="17" fill="#fff" fill-opacity=".85"/><ellipse cx="50" cy="92" rx="34" ry="30" fill="#fff" fill-opacity=".85"/></svg>`}</div>`
  return `<div class="${cls}" style="${pos}width:${size}px;height:${size}px;border-radius:50%;${ringCss}${style}">${inner}</div>`
}

export function statTile({ label, value, delta = null, x = 0, y = 0, w = 300, h = 170, theme = 'light', spark = true, id = '' } = {}) {
  const p = getTheme(theme)
  const pts = [0.7, 0.55, 0.62, 0.4, 0.46, 0.25, 0.3, 0.1]
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${f((i / 7) * (w - 56))} ${f(v * 44)}`).join(' ')
  const sp = spark ? `<svg class="abs" style="left:28px;bottom:20px" width="${w - 56}" height="48" viewBox="0 0 ${w - 56} 48"><defs><linearGradient id="st${id}" x1="0" x2="1"><stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="${p.lavender}"/></linearGradient></defs><path d="${d}" fill="none" stroke="url(#st${id})" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ''
  const inner = `${text(label, { x: 28, y: 22, size: 22, weight: 600, color: p.onSurfaceVariant, theme })}${text(`<span class="statval">${value}</span>`, { x: 28, y: 52, size: 54, weight: 700, font: 'display', color: p.onSurface, theme })}${delta ? chip({ label: delta, x: w - 130, y: 24, size: 20, theme, color: '#D7F5E6', style: 'color:#0E7A47' }) : ''}${sp}`
  return glassCard({ x, y, w, h, r: 26, theme, inner })
}

export function campaignCard({ x = 0, y = 0, w = 640, h = 340, theme = 'light', title = 'Spring glow launch', brand = 'Rosé Atelier', budget = '$1,200', tag = 'Barter + paid', seed = 3 } = {}) {
  const p = getTheme(theme)
  const hero = `<div class="abs" style="left:0;top:0;width:${w}px;height:${h * 0.5}px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.lavender})"><div class="abs" style="right:24px;top:10px;width:110px;height:110px">${ornamentSvg('bow', { size: 110, clay: true, color: '#FFFFFF', seed })}</div><div class="abs" style="left:30px;top:30px;width:60px;height:60px">${ornamentSvg('sparkle4', { size: 60, color: '#FFFFFF' })}</div></div>`
  const inner = `${hero}${text(title, { x: 28, y: h * 0.5 + 22, size: 34, weight: 600, font: 'display', theme })}${text(brand, { x: 28, y: h * 0.5 + 72, size: 24, color: p.onSurfaceVariant, theme })}${chip({ label: tag, x: 28, y: h - 66, size: 22, theme })}${text(budget, { x: w - 190, y: h - 70, w: 160, size: 36, weight: 700, align: 'right', color: p.primary, theme })}`
  return glassCard({ x, y, w, h, theme, inner })
}

export function creatorCard({ x = 0, y = 0, w = 420, h = 520, theme = 'light', name = 'Maya Rose', handle = '@mayarose', stats = ['128K', '6.4%', '4.9'], seed = 2 } = {}) {
  const p = getTheme(theme)
  const labels = ['Followers', 'Engage', 'Rating']
  const cols = stats.map((s, i) => `<div class="abs" style="left:${24 + i * ((w - 48) / 3)}px;top:${h - 120}px;width:${(w - 48) / 3}px;text-align:center">${text(s, { size: 32, weight: 700, font: 'display', align: 'center', theme })}${text(labels[i], { size: 18, color: p.onSurfaceVariant, align: 'center', theme })}</div>`).join('')
  const inner = `<div class="abs" style="left:0;top:0;width:${w}px;height:${h * 0.45}px;background:linear-gradient(160deg,${p.accentSoft},${p.lavender}66)"></div>${avatar({ size: 150, x: w / 2 - 75, y: h * 0.45 - 75, ring: true, seed, theme })}${text(name, { x: 0, y: h * 0.45 + 90, w, size: 36, weight: 600, font: 'display', align: 'center', theme })}${text(handle, { x: 0, y: h * 0.45 + 140, w, size: 24, color: p.onSurfaceVariant, align: 'center', theme })}${cols}`
  return glassCard({ x, y, w, h, theme, inner, r: 32 })
}

export function notification({ x = 0, y = 0, w = 640, h = 130, theme = 'light', title = 'New offer accepted', body = 'Rosé Atelier approved your pitch', ic = 'bell' } = {}) {
  const p = getTheme(theme)
  const inner = `<div class="abs" style="left:22px;top:${(h - 72) / 2}px;width:72px;height:72px;border-radius:22px;background:linear-gradient(135deg,${p.primaryGradient[0]},${p.primaryGradient[1]});display:flex;align-items:center;justify-content:center">${icon(ic, { size: 38, color: '#fff', stroke: 2 })}</div>${text(title, { x: 116, y: 24, size: 28, weight: 700, w: w - 140, theme })}${text(body, { x: 116, y: 66, size: 22, color: p.onSurfaceVariant, w: w - 140, theme })}`
  return glassCard({ x, y, w, h, r: 30, theme, inner })
}

export function invoiceRow({ x = 0, y = 0, w = 640, h = 110, theme = 'light', title = 'Invoice #2041', sub = 'Paid today', amount = '$480.00', status = 'Paid' } = {}) {
  const p = getTheme(theme)
  const inner = `<div class="abs" style="left:22px;top:${(h - 64) / 2}px;width:64px;height:64px;border-radius:20px;background:${p.accentSoft};display:flex;align-items:center;justify-content:center">${icon('receipt', { size: 34, color: p.primary, stroke: 2 })}</div>${text(title, { x: 108, y: 22, size: 26, weight: 700, theme })}${text(sub, { x: 108, y: 58, size: 20, color: p.onSurfaceVariant, theme })}${text(amount, { x: w - 270, y: 18, w: 240, size: 30, weight: 700, align: 'right', font: 'display', theme })}${chip({ label: status, x: w - 160, y: 62, size: 18, theme, color: '#D7F5E6', style: 'color:#0E7A47' })}`
  return glassCard({ x, y, w, h, r: 26, theme, inner })
}

export function gradientText(str, { font = 'script', size = 120, theme = 'light', x = null, y = null, w = null, align = 'center', style = '' } = {}) {
  const p = getTheme(theme)
  const pos = x !== null ? `position:absolute;left:${f(x)}px;top:${f(y)}px;` : ''
  return `<div style="${pos}${w !== null ? `width:${f(w)}px;` : ''}font-family:${families[font] || font};font-size:${size}px;text-align:${align};line-height:1.2;background:linear-gradient(90deg,${p.wordmark[0]},${p.wordmark[1]});-webkit-background-clip:text;background-clip:text;color:transparent;${style}">${str}</div>`
}
