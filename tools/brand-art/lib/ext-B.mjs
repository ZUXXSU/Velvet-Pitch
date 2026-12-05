import { shade, ornamentSvg } from './ornaments.mjs'
import { iconPaths } from './icons.mjs'
import { doc } from './layout.mjs'

const used = new Set()
const f = n => Math.round(n * 100) / 100

export const C = { pink: '#FF4D9D', rose: '#FF8DC2', blush: '#FFB3D1', lav: '#B79CFF', gold: '#F2C46D', plum: '#3A0F2E', white: '#FFFFFF', deep: '#D6277F', cream: '#FFF4F9', mauve: '#C2528D' }

const hid = h => h.replace('#', '').toLowerCase()

export function G(hex) {
  used.add(hex)
  return `url(#g${hid(hex)})`
}

function gdef(hex) {
  return `<radialGradient id="g${hid(hex)}" cx="30%" cy="24%" r="95%"><stop offset="0" stop-color="${shade(hex, 0.5)}"/><stop offset="0.45" stop-color="${hex}"/><stop offset="1" stop-color="${shade(hex, -0.24)}"/></radialGradient>`
}

const filters = `<filter id="sh" x="-30%" y="-30%" width="170%" height="185%"><feDropShadow dx="0" dy="14" stdDeviation="11" flood-color="#7A1650" flood-opacity="0.3"/></filter><filter id="sm" x="-30%" y="-30%" width="170%" height="185%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#7A1650" flood-opacity="0.28"/></filter><filter id="bl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>`

export function svg(w, h, inner, extra = '') {
  const d = [...used].map(gdef).join('')
  used.clear()
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;left:0;top:0" overflow="visible"><defs>${d}${filters}${extra}</defs>${inner}</svg>`
}

export const rect = (x, y, w, h, r, c, fl = 'sh') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${G(c)}" filter="url(#${fl})"/>`
export const circ = (x, y, r, c, fl = 'sh') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${G(c)}" filter="url(#${fl})"/>`
export const ell = (x, y, rx, ry, c, fl = 'sh') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${G(c)}" filter="url(#${fl})"/>`
export const path = (d, c, fl = 'sh', extra = '') => `<path d="${d}" fill="${G(c)}" filter="url(#${fl})" ${extra}/>`
export const flat = (d, c, o = 1, extra = '') => `<path d="${d}" fill="${c}" fill-opacity="${o}" ${extra}/>`
export const stroke = (d, c, w, o = 1, fl = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${fl ? ` filter="url(#${fl})"` : ''}/>`
export const grp = (inner, x = 0, y = 0, rot = 0, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})">${inner}</g>`
export const hl = (x, y, rx, ry, rot = -30, o = 0.6) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${f(x)} ${f(y)})" fill="#fff" fill-opacity="${o}"/>`
export const ground = (x, y, rx, ry, o = 0.2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#7A1650" fill-opacity="${o}" filter="url(#bl)"/>`

export function ic(name, x, y, size, color = '#fff', sw = 2, solid = false) {
  return `<svg x="${f(x - size / 2)}" y="${f(y - size / 2)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${solid ? color : 'none'}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" overflow="visible">${iconPaths[name]}</svg>`
}

export function orn(name, x, y, size, o = {}) {
  return `<g transform="translate(${f(x - size / 2)} ${f(y - size / 2)}) rotate(${o.rot || 0} ${size / 2} ${size / 2})">${ornamentSvg(name, { size, clay: true, ...o, rot: 0 })}</g>`
}

export function glow(x, y, r, c = '#FFD9EA', o = 0.7) {
  const id = `gl${hid(c)}${Math.round(r)}`
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`
}

export function lin(id, a, b, ang = 135) {
  const r = (ang * Math.PI) / 180
  const x2 = f(0.5 + Math.cos(r) / 2)
  const y2 = f(0.5 + Math.sin(r) / 2)
  return `<linearGradient id="${id}" x1="${f(1 - x2)}" y1="${f(1 - y2)}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
}

export function sceneT(w, h, inner) {
  return doc({ width: w, height: h, transparent: true, body: svg(w, h, inner) })
}

export function sceneO(w, h, inner, extra = '', bg = '#FFDDEB') {
  return doc({ width: w, height: h, bg, body: svg(w, h, inner, extra) })
}

export { shade, ornamentSvg }
