import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { logo, logoColors, wordmarkGradients } from './tokens.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const paths = JSON.parse(readFileSync(join(root, 'branding', 'splash_paths.json'), 'utf8'))

const WM = paths.wordmark
const GL = WM.glyphs
const P_START = GL.findIndex(g => g.char === 'P')
const P_X = GL[P_START].x
const LINE_GAP = 780
const LINE2_SHIFT = 420

export const markBox = { x: 30, y: 30, w: 1440, h: 1440 }
const CX = 750
const CY = 750
const R = 720

const r2 = n => Math.round(n * 100) / 100

export const markVariants = {
  colour: { disc: logo.magenta, glyph: '#FFFFFF', star: logo.star },
  white: { disc: '#FFFFFF', glyph: logo.magenta, star: logo.magenta },
  plum: { disc: '#3A0F2E', glyph: '#FFFFFF', star: logo.star },
  dark: { disc: logoColors.dark.disc, glyph: '#FFFFFF', star: logo.star, ring: logoColors.dark.ring },
  mono: { disc: '#000000', glyph: '#000000', knock: true }
}

export function markParts({ variant = 'colour', id = 'mk', write = false } = {}) {
  const v = markVariants[variant] || markVariants.colour
  const defs = []
  let disc
  if (variant === 'colour') {
    disc = `<circle class="mk-disc" cx="${CX}" cy="${CY}" r="${R}" fill="${logo.magenta}"/>`
  } else if (v.ring) {
    disc = `<circle class="mk-disc" cx="${CX}" cy="${CY}" r="${R - 14}" fill="${v.disc}" stroke="${v.ring}" stroke-width="28"/>`
  } else {
    disc = `<circle class="mk-disc" cx="${CX}" cy="${CY}" r="${R}" fill="${v.disc}"/>`
  }
  let glyphFill = v.glyph
  let wrapStart = ''
  let wrapEnd = ''
  if (v.knock) {
    defs.push(`<mask id="${id}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="1500" height="1500"><rect width="1500" height="1500" fill="#fff"/><path d="${paths.logo.v}" fill="#000"/><path d="${paths.logo.star}" fill="#000"/></mask>`)
    return { defs: defs.join(''), body: `<g mask="url(#${id}-m)">${disc}</g>` }
  }
  let vAttr = `fill="${glyphFill}"`
  const starFill = v.star || glyphFill
  let sAttr = `fill="${starFill}"`
  if (write) {
    vAttr = `fill="${glyphFill}" fill-opacity="0" stroke="${glyphFill}" stroke-width="10" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" stroke-opacity="0"`
    sAttr = `fill="${starFill}" fill-opacity="1"`
  }
  const body = `${wrapStart}${disc}<path class="mk-v" d="${paths.logo.v}" ${vAttr}/><path class="mk-star" d="${paths.logo.star}" ${sAttr} style="transform-box:fill-box;transform-origin:center"/>${wrapEnd}`
  return { defs: defs.join(''), body }
}

export function logoMark({ variant = 'colour', size = 512, id = 'mk', write = false, transparent = true } = {}) {
  const { defs, body } = markParts({ variant, id, write })
  const b = markBox
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" overflow="visible"><defs>${defs}</defs>${body}</svg>`
}

function layoutGlyphs(layout) {
  const out = []
  if (layout === 'two') {
    GL.forEach((g, i) => {
      if (i < P_START) out.push({ d: g.d, ox: 0, oy: 0, b: g.bounds, adv: g.advance, ch: g.char, line: 0 })
      else out.push({ d: g.d, ox: LINE2_SHIFT - P_X, oy: LINE_GAP, b: g.bounds, adv: g.advance, ch: g.char, line: 1 })
    })
  } else {
    GL.forEach(g => out.push({ d: g.d, ox: 0, oy: 0, b: g.bounds, adv: g.advance, ch: g.char, line: 0 }))
  }
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const g of out) {
    x0 = Math.min(x0, g.b[0] + g.ox)
    x1 = Math.max(x1, g.b[2] + g.ox)
    y0 = Math.min(y0, g.b[1] + g.oy)
    y1 = Math.max(y1, g.b[3] + g.oy)
  }
  return { glyphs: out, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }
}

export function wordmarkParts({ layout = 'single', fill = 'gradient', theme = 'light', id = 'wm', write = false, strokeWidth = 16, underline = false } = {}) {
  const { glyphs, box } = layoutGlyphs(layout)
  const stops = wordmarkGradients[theme] || wordmarkGradients.light
  let paint = fill
  const defs = []
  if (fill === 'gradient') {
    paint = `url(#${id}-g)`
    defs.push(`<linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="${box.x}" y1="${box.y}" x2="${box.x + box.w}" y2="${box.y + box.h * (layout === 'two' ? 0.9 : 0.15)}"><stop offset="0" stop-color="${stops[0]}"/><stop offset="1" stop-color="${stops[1]}"/></linearGradient>`)
  }
  const els = glyphs.map((g, i) => {
    const tr = g.ox || g.oy ? ` transform="translate(${g.ox} ${g.oy})"` : ''
    if (!write) return `<path class="g" d="${g.d}" fill="${paint}"${tr}/>`
    return `<path class="g" data-i="${i}" data-w="${g.adv}" d="${g.d}" fill="${paint}" fill-opacity="0" stroke="${paint}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"${tr}/>`
  })
  let body = els.join('')
  let h = box.h
  let y = box.y
  if (underline) {
    const uy = box.y + box.h + 40
    const x0 = box.x + box.w * 0.08
    const x1 = box.x + box.w * 0.92
    const sd = swooshPath(x0, x1, uy, 46)
    body += write
      ? `<path class="swoosh" d="${sd}" fill="none" stroke="${paint}" stroke-width="22" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" stroke-opacity="0"/>`
      : `<path class="swoosh" d="${sd}" fill="none" stroke="${paint}" stroke-width="22" stroke-linecap="round"/>`
    h = uy + 40 - box.y
  }
  if (write) body += `<circle class="pen" r="26" fill="${stops[1]}" opacity="0"/>`
  return { defs: defs.join(''), body, box: { x: box.x, y, w: box.w, h }, glyphs, paint }
}

export function swooshPath(x0, x1, y, amp = 40) {
  const w = x1 - x0
  return `M${r2(x0)} ${r2(y)} C${r2(x0 + w * 0.3)} ${r2(y + amp)} ${r2(x0 + w * 0.65)} ${r2(y - amp)} ${r2(x1)} ${r2(y - amp * 0.2)}`
}

export function wordmark({ layout = 'single', fill = 'gradient', theme = 'light', id = 'wm', write = false, pad = 0.08, underline = false, background = null, strokeWidth = 16 } = {}) {
  const p = wordmarkParts({ layout, fill, theme, id, write, underline, strokeWidth })
  const m = Math.max(p.box.w, p.box.h) * pad
  const vb = [p.box.x - m, p.box.y - m, p.box.w + 2 * m, p.box.h + 2 * m].map(r2)
  const bg = background ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${background}"/>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${vb[2]}" height="${vb[3]}"><defs>${p.defs}</defs>${bg}${p.body}</svg>`
  return { svg, viewBox: vb, width: vb[2], height: vb[3], count: p.glyphs.length, box: p.box }
}

export const inkFor = {
  colour: { mark: 'colour', wordmark: 'gradient' },
  white: { mark: 'white', wordmark: '#FFFFFF' },
  plum: { mark: 'plum', wordmark: '#3A0F2E' },
  mono: { mark: 'mono', wordmark: '#000000' }
}

function nestedMark(variant, x, y, size, id) {
  const m = markParts({ variant, id })
  const b = markBox
  return { defs: m.defs, body: `<svg x="${r2(x)}" y="${r2(y)}" width="${r2(size)}" height="${r2(size)}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${m.body}</svg>` }
}

function svgDoc(vb, defs, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(r2).join(' ')}" width="${r2(vb[2])}" height="${r2(vb[3])}"><defs>${defs}</defs>${body}</svg>`
}

export function lockup({ kind = 'horizontal', ink = 'colour', pad = 0.08, theme = 'light' } = {}) {
  const cfg = inkFor[ink] || inkFor.colour
  const layout = kind === 'square' ? 'two' : 'single'
  const wm = wordmarkParts({ layout, fill: cfg.wordmark, theme: ink === 'colour' ? theme : 'light', id: 'lk-w' })
  const wb = wm.box
  const defs = [wm.defs]
  let body = ''
  let cw
  let ch
  if (kind === 'horizontal') {
    const d = 1100
    const gap = 260
    const markDefs = nestedMark(cfg.mark, 0, 0, d, 'lk-m')
    const wy = d / 2 - (wb.y + wb.h / 2)
    const sc = 1
    cw = d + gap + wb.w
    ch = Math.max(d, wb.h)
    defs.push(markDefs.defs)
    body = markDefs.body + `<g transform="translate(${r2(d + gap - wb.x)} ${r2(wy)}) scale(${sc})">${wm.body}</g>`
    const m = Math.max(cw, ch) * pad
    return svgDoc([-m, -m, cw + 2 * m, ch + 2 * m], defs.join(''), body)
  }
  if (kind === 'stacked') {
    const d = 1500
    const gap = 330
    const markDefs = nestedMark(cfg.mark, (wb.w - d) / 2, 0, d, 'lk-m')
    cw = Math.max(wb.w, d)
    const ox = (cw - wb.w) / 2
    const oy = d + gap - wb.y
    ch = d + gap + wb.h
    defs.push(markDefs.defs)
    body = markDefs.body + `<g transform="translate(${r2(ox - wb.x)} ${r2(oy)})">${wm.body}</g>`
    const m = Math.max(cw, ch) * pad
    return svgDoc([Math.min(0, (wb.w - d) / 2) - m, -m, cw + 2 * m, ch + 2 * m], defs.join(''), body)
  }
  const S = 3000
  const tileFill = { colour: ['#FF6FB5', '#D6277F'], white: ['#FFFFFF', '#FFFFFF'], plum: ['#3A0F2E', '#2B0E24'], mono: ['#000000', '#000000'] }[ink]
  const markVariant = { colour: 'white', white: 'colour', plum: 'colour', mono: 'white' }[ink]
  const titleFill = { colour: '#FFFFFF', white: null, plum: null, mono: '#FFFFFF' }[ink]
  const wm2 = wordmarkParts({ layout: 'two', fill: titleFill || (ink === 'white' ? 'gradient' : logoColors.wordmark.dark[1]), theme: ink === 'plum' ? 'dark' : 'light', id: 'lk-s' })
  const d = 1000
  const mx = (S - d) / 2
  const my = 390
  const mk = nestedMark(markVariant, mx, my, d, 'lk-q')
  const tw = 1500
  const sc = tw / wm2.box.w
  const ty = my + d + 130
  const th = wm2.box.h * sc
  const tx = (S - tw) / 2
  const defsS = [`<linearGradient id="lk-t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tileFill[0]}"/><stop offset="1" stop-color="${tileFill[1]}"/></linearGradient>`, wm2.defs, mk.defs]
  const tile = `<rect width="${S}" height="${S}" rx="${S * 0.22}" fill="url(#lk-t)"/>`
  const sparkle = ink === 'mono' ? '' : `<circle cx="${S * 0.84}" cy="${S * 0.17}" r="150" fill="#FFFFFF" fill-opacity="0.10"/><circle cx="${S * 0.12}" cy="${S * 0.9}" r="210" fill="#FFFFFF" fill-opacity="0.08"/>`
  body = tile + sparkle + mk.body + `<g transform="translate(${r2(tx - wm2.box.x * sc)} ${r2(ty - wm2.box.y * sc)}) scale(${r2(sc * 1000) / 1000})">${wm2.body}</g>`
  return svgDoc([0, 0, S, S], defsS.join(''), body)
}
