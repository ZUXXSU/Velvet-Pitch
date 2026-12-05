import { rng } from './motion.mjs'
import { ornamentColors } from './tokens.mjs'

const f = n => Math.round(n * 100) / 100

export const shapes = {
  heart: 'M0 40 C-42 14 -50 -14 -31 -31 C-17 -43 -2 -35 0 -22 C2 -35 17 -43 31 -31 C50 -14 42 14 0 40Z',
  sparkle4: 'M0 -50 C4 -16 16 -4 50 0 C16 4 4 16 0 50 C-4 16 -16 4 -50 0 C-16 -4 -4 -16 0 -50Z',
  petal: 'M0 -46 C30 -34 40 4 0 46 C-40 4 -30 -34 0 -46Z',
  star5: 'M0 -48 L13 -16 L47 -14 L21 8 L30 42 L0 23 L-30 42 L-21 8 L-47 -14 L-13 -16Z',
  crown: 'M-42 22 L-46 -24 L-22 0 L0 -36 L22 0 L46 -24 L42 22Z',
  crownBase: 'M-42 28 H42 V40 H-42Z',
  bowLoopL: 'M0 0 C-12 -32 -54 -38 -52 -6 C-50 24 -16 20 0 0Z',
  bowLoopR: 'M0 0 C12 -32 54 -38 52 -6 C50 24 16 20 0 0Z',
  bowTailL: 'M-3 4 L-24 44 L-11 37 L-4 50 L3 6Z',
  bowTailR: 'M3 4 L24 44 L11 37 L4 50 L-3 6Z',
  curl: 'M-46 30 C-46 -18 8 -40 30 -12 C46 14 12 34 0 14 C-6 2 12 -6 20 4'
}

export const names = ['heart', 'heartOutline', 'sparkle4', 'sparkleCluster', 'bow', 'ribbonCurl', 'pearl', 'glitter', 'coin', 'confetti', 'crown', 'flower', 'petal', 'star5']

function shade(hex, amt) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16)
  const c = v => Math.max(0, Math.min(255, Math.round(v + (amt > 0 ? (255 - v) * amt : v * amt))))
  const r = c((n >> 16) & 255)
  const g = c((n >> 8) & 255)
  const b = c(n & 255)
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')
}

export { shade }

function clayDefs(id, color) {
  return `<radialGradient id="${id}-c" cx="34%" cy="26%" r="90%"><stop offset="0" stop-color="${shade(color, 0.55)}"/><stop offset="0.45" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -0.22)}"/></radialGradient><filter id="${id}-s" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="${shade(color, -0.45)}" flood-opacity="0.35"/></filter>`
}

function clayShape(d, id, extra = '') {
  return `<g filter="url(#${id}-s)"><path d="${d}" fill="url(#${id}-c)" ${extra}/><path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2.4" transform="scale(0.9)"/></g>`
}

function fill(d, color, id, clay, extra = '') {
  return clay ? clayShape(d, id, extra) : `<path d="${d}" fill="${color}" ${extra}/>`
}

const builders = {
  heart: (o, id) => ({ defs: o.clay ? clayDefs(id, o.color) : '', body: fill(shapes.heart, o.color, id, o.clay) + (o.clay ? `<ellipse cx="-17" cy="-24" rx="10" ry="6" transform="rotate(-35 -17 -24)" fill="#fff" fill-opacity="0.65"/>` : '') }),
  heartOutline: (o, id) => ({ defs: '', body: `<path d="${shapes.heart}" fill="none" stroke="${o.color}" stroke-width="${o.stroke || 6}" stroke-linejoin="round"/>` }),
  sparkle4: (o, id) => ({ defs: o.clay ? clayDefs(id, o.color) : '', body: fill(shapes.sparkle4, o.color, id, o.clay) }),
  sparkleCluster: (o, id) => ({
    defs: '',
    body: `<path d="${shapes.sparkle4}" fill="${o.color}" transform="translate(-8 6) scale(0.8)"/><path d="${shapes.sparkle4}" fill="${o.color2}" transform="translate(30 -30) scale(0.4)"/><path d="${shapes.sparkle4}" fill="${o.color2}" transform="translate(-34 -28) scale(0.26)"/><circle cx="34" cy="30" r="4.5" fill="${o.color}"/>`
  }),
  bow: (o, id) => ({
    defs: o.clay ? clayDefs(id, o.color) : '',
    body: [shapes.bowTailL, shapes.bowTailR, shapes.bowLoopL, shapes.bowLoopR].map(d => fill(d, o.color, id, o.clay)).join('') + `<ellipse cx="0" cy="0" rx="10" ry="11" fill="${shade(o.color, -0.18)}"/><ellipse cx="-3" cy="-3" rx="4" ry="3.5" fill="#fff" fill-opacity="0.5"/>`
  }),
  ribbonCurl: (o, id) => ({ defs: '', body: `<path d="${shapes.curl}" fill="none" stroke="${o.color}" stroke-width="${o.stroke || 9}" stroke-linecap="round"/><path d="${shapes.curl}" fill="none" stroke="#fff" stroke-opacity="0.4" stroke-width="2.5" stroke-linecap="round" transform="translate(-2 -2)"/>` }),
  pearl: (o, id) => ({
    defs: `<radialGradient id="${id}-p" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.5" stop-color="${shade(o.color, 0.6)}"/><stop offset="1" stop-color="${shade(o.color, -0.1)}"/></radialGradient><filter id="${id}-s" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="${shade(o.color, -0.5)}" flood-opacity="0.3"/></filter>`,
    body: `<circle r="40" fill="url(#${id}-p)" filter="url(#${id}-s)"/><ellipse cx="-14" cy="-16" rx="11" ry="7" transform="rotate(-35 -14 -16)" fill="#fff" fill-opacity="0.85"/>`
  }),
  glitter: (o, id) => ({ defs: '', body: `<path d="${shapes.sparkle4}" fill="${o.color}"/><circle r="9" fill="#fff" fill-opacity="0.9"/>` }),
  coin: (o, id) => ({
    defs: `<linearGradient id="${id}-k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1BF"/><stop offset="0.5" stop-color="${o.color}"/><stop offset="1" stop-color="${shade(o.color, -0.28)}"/></linearGradient><filter id="${id}-s" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#8a5a00" flood-opacity="0.3"/></filter>`,
    body: `<circle r="42" fill="url(#${id}-k)" filter="url(#${id}-s)"/><circle r="32" fill="none" stroke="${shade(o.color, -0.3)}" stroke-width="3" stroke-opacity="0.7"/><path d="${shapes.star5}" fill="${shade(o.color, -0.3)}" fill-opacity="0.75" transform="scale(0.45)"/><ellipse cx="-16" cy="-22" rx="12" ry="5" transform="rotate(-35 -16 -22)" fill="#fff" fill-opacity="0.7"/>`
  }),
  confetti: (o, id) => {
    const r = rng(o.seed || 1)
    const k = Math.floor(r() * 3)
    if (k === 0) return { defs: '', body: `<rect x="-30" y="-14" width="60" height="28" rx="5" fill="${o.color}"/>` }
    if (k === 1) return { defs: '', body: `<circle r="22" fill="${o.color}"/>` }
    return { defs: '', body: `<path d="M-40 0 C-26 -26 -14 26 0 0 C14 -26 26 26 40 0" fill="none" stroke="${o.color}" stroke-width="10" stroke-linecap="round"/>` }
  },
  crown: (o, id) => ({
    defs: o.clay ? clayDefs(id, o.color) : '',
    body: fill(shapes.crown, o.color, id, o.clay) + fill(shapes.crownBase, shade(o.color, -0.12), id, o.clay) + [-46, 0, 46].map((x, i) => `<circle cx="${x}" cy="${i === 1 ? -38 : -26}" r="7" fill="#fff"/>`).join('')
  }),
  flower: (o, id) => ({
    defs: o.clay ? clayDefs(id, o.color) : '',
    body: [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a}) translate(0 -22) scale(0.55)">${fill(shapes.petal, o.color, id, o.clay)}</g>`).join('') + `<circle r="11" fill="${o.color2}"/><circle cx="-3" cy="-3" r="4" fill="#fff" fill-opacity="0.6"/>`
  }),
  petal: (o, id) => ({ defs: o.clay ? clayDefs(id, o.color) : '', body: fill(shapes.petal, o.color, id, o.clay) + `<path d="M0 -36 C4 -10 4 14 0 36" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2"/>` }),
  star5: (o, id) => ({ defs: o.clay ? clayDefs(id, o.color) : '', body: fill(shapes.star5, o.color, id, o.clay, 'stroke-linejoin="round"') })
}

let uid = 0

export function ornament(name, opts = {}) {
  const seed = opts.seed || 1
  const r = rng(seed * 7919 + 13)
  const color = opts.color || ornamentColors[Math.floor(r() * ornamentColors.length)]
  const o = { ...opts, color, color2: opts.color2 || '#F2C46D', seed, clay: !!opts.clay }
  const id = opts.id || `o${seed}-${uid++}`
  const b = builders[name]
  if (!b) throw new Error(`unknown ornament ${name}`)
  return b(o, id)
}

export function ornamentSvg(name, opts = {}) {
  const size = opts.size || 120
  const { defs, body } = ornament(name, opts)
  const tr = opts.rot ? ` transform="rotate(${f(opts.rot)})"` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-60 -60 120 120" overflow="visible"><defs>${defs}</defs><g${tr}>${body}</g></svg>`
}

export function ornamentEl(name, { x = 0, y = 0, size = 120, rot = 0, cls = '', style = '', ...rest } = {}) {
  return `<div class="orn ${cls}" style="position:absolute;left:${f(x - size / 2)}px;top:${f(y - size / 2)}px;width:${size}px;height:${size}px;${style}">${ornamentSvg(name, { ...rest, size, rot })}</div>`
}

export function scatter({ seed = 1, n = 12, width, height, names: nm = ['heart', 'sparkle4', 'pearl', 'glitter', 'bow', 'flower', 'coin', 'crown', 'ribbonCurl'], min = 60, max = 150, margin = 40, clay = true, avoid = null }) {
  const r = rng(seed)
  const out = []
  let guard = 0
  while (out.length < n && guard++ < n * 40) {
    const size = min + r() * (max - min)
    const x = margin + r() * (width - 2 * margin)
    const y = margin + r() * (height - 2 * margin)
    if (avoid && x > avoid.x && x < avoid.x + avoid.w && y > avoid.y && y < avoid.y + avoid.h) continue
    if (out.some(o => Math.hypot(o.x - x, o.y - y) < (o.size + size) * 0.55)) continue
    out.push({ name: nm[Math.floor(r() * nm.length)], x, y, size, rot: (r() - 0.5) * 50, seed: Math.floor(r() * 1e6) + 1, clay })
  }
  return out
}
