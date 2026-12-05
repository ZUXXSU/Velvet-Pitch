import { doc, text, glassCard } from '../lib/layout.mjs'
import { names, ornamentSvg } from '../lib/ornaments.mjs'
import { iconNames, icon } from '../lib/icons.mjs'
import { markVariants, logoMark } from '../lib/glyphs.mjs'

const W = 2400

const motions = [
  ['popIn', 'scale+fade overshoot spring'],
  ['burstFromCentre', 'radial burst from origin, then idle float+twinkle'],
  ['floatLoop / orbit', 'periodic drift, loop-safe'],
  ['twinkle', 'opacity+scale pulse, loop-safe'],
  ['writeOn', 'per-glyph stroke draw, pen dot, fill fade'],
  ['strokeDraw', 'single path draw then fill'],
  ['lightSweep', 'diagonal shine bar'],
  ['kenBurns / parallax', 'slow push, depth drift'],
  ['reveal / slide / fade', 'wipe, mask, slide transitions'],
  ['kineticText', 'per-word / per-letter staggered pops'],
  ['counter', 'number tick-up'],
  ['confettiBurst', 'seeded physics confetti'],
  ['cardFlip / cardStack', '3D flip, stacked card entry'],
  ['Timeline.sequence', 'scenes with crossfade/slide/wipe overlaps']
]

export default {
  id: 'catalog',
  width: W,
  height: 2300,
  duration: 1,
  build({ theme }) {
    let y = 40
    let out = text('Velvet Pitch brand-art catalogue', { font: 'display', size: 56, weight: 600, x: 60, y, w: 1600, theme })
    y += 110
    out += text('Ornaments (flat top row, clay bottom row)', { size: 30, weight: 700, x: 60, y, w: 1200, theme })
    y += 50
    const cell = 150
    names.forEach((n, i) => {
      const x = 60 + i * 160
      out += `<div style="position:absolute;left:${x}px;top:${y}px">${ornamentSvg(n, { size: cell, color: ['#FF4D9D', '#B79CFF', '#F2C46D', '#FF40FF'][i % 4], seed: i + 2 })}</div>`
      out += `<div style="position:absolute;left:${x}px;top:${y + 170}px">${ornamentSvg(n, { size: cell, color: ['#FF4D9D', '#B79CFF', '#F2C46D', '#FF40FF'][i % 4], seed: i + 2, clay: true })}</div>`
      out += text(n, { size: 17, x: x + 10, y: y + 335, w: 150, theme, align: 'center', weight: 600 })
    })
    y += 380
    out += text('Logo marks', { size: 30, weight: 700, x: 60, y, w: 600, theme })
    Object.keys(markVariants).forEach((v, i) => {
      out += `<div style="position:absolute;left:${60 + i * 200}px;top:${y + 50}px">${logoMark({ variant: v, size: 160, id: 'cm' + i })}</div>`
      out += text(v, { size: 18, x: 60 + i * 200, y: y + 215, w: 160, align: 'center', weight: 600, theme })
    })
    y += 260
    out += text(`Icons (${iconNames.length})`, { size: 30, weight: 700, x: 60, y, w: 600, theme })
    y += 50
    iconNames.forEach((n, i) => {
      const col = i % 12
      const row = Math.floor(i / 12)
      const x = 60 + col * 190
      const yy = y + row * 150
      out += `<div style="position:absolute;left:${x + 50}px;top:${yy}px">${icon(n, { size: 70, color: '#D6277F', solid: i % 5 === 0, stroke: 1.7 })}</div>`
      out += text(n, { size: 17, x, y: yy + 82, w: 170, align: 'center', weight: 600, color: '#7E5C70', theme })
    })
    y += Math.ceil(iconNames.length / 12) * 150 + 20
    out += text('Motion primitives (lib/motion.mjs)', { size: 30, weight: 700, x: 60, y, w: 900, theme })
    y += 50
    motions.forEach((m, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      out += glassCard({ x: 60 + col * 1140, y: y + row * 84, w: 1100, h: 70, r: 20, theme, inner: text(`<b>${m[0]}</b> &nbsp; ${m[1]}`, { size: 24, x: 24, y: 18, w: 1060, theme }) })
    })
    return doc({ width: W, height: 2300, theme, body: out })
  }
}
