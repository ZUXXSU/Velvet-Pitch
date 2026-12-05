import { C, rect, circ, ell, path, stroke, grp, hl, ic, orn, glow, lin, svg, sceneO } from '../lib/ext-B.mjs'
import { logoMark } from '../lib/glyphs.mjs'
import { scatter } from '../lib/ornaments.mjs'
import { doc } from '../lib/layout.mjs'

const avatar = () => {
  const extra = lin('bgA', '#FFD9EA', '#E3D5FF', 135) + lin('ringA', '#FF4D9D', '#F2C46D', 135) + `<clipPath id="disc"><circle cx="256" cy="256" r="196"/></clipPath>`
  const inner = `<rect width="512" height="512" fill="url(#bgA)"/>` + glow(256, 256, 300, '#FFFFFF', 0.7) +
    `<circle cx="256" cy="256" r="196" fill="#FFB3D1"/><g clip-path="url(#disc)"><rect width="512" height="512" fill="${'#FFC0DB'}"/>` +
    ell(256, 445, 150, 140, C.rose) + circ(256, 205, 70, '#FFE3F0') + hl(234, 178, 20, 8, -35, 0.7) + `</g>` +
    `<circle cx="256" cy="256" r="212" fill="none" stroke="url(#ringA)" stroke-width="16"/>` +
    orn('sparkle4', 420, 96, 50, { color: C.gold, seed: 81 }) + orn('heart', 92, 410, 44, { color: C.rose, seed: 82, rot: -12 }) + orn('pearl', 440, 420, 30, { color: '#FFFFFF', seed: 83 })
  return sceneO(512, 512, inner, extra)
}

const brand = () => {
  const extra = lin('bgB', '#FF8DC2', '#D6277F', 135)
  const inner = `<rect width="512" height="512" fill="url(#bgB)"/>` + glow(160, 130, 340, '#FFFFFF', 0.45) +
    circ(256, 260, 150, '#FFE3F0') + hl(200, 170, 50, 16, -40, 0.6) +
    ic('store', 256, 262, 190, '#D6277F', 1.5) +
    orn('star5', 400, 110, 74, { color: C.gold, seed: 84, rot: 12 }) + orn('sparkle4', 100, 120, 44, { color: '#FFFFFF', seed: 85 }) +
    orn('heart', 410, 410, 50, { color: '#FFFFFF', seed: 86, rot: 12 }) + orn('pearl', 98, 410, 34, { color: '#FFFFFF', seed: 87 })
  return sceneO(512, 512, inner, extra)
}

const cover = () => {
  const extra = lin('bgC', '#FFB3D1', '#E3D5FF', 20)
  const sc = scatter({ seed: 91, n: 18, width: 1500, height: 500, names: ['heart', 'sparkle4', 'pearl', 'bow', 'flower'], min: 44, max: 96, margin: 60, avoid: { x: 560, y: 120, w: 380, h: 260 } })
  const mark = logoMark({ variant: 'colour', size: 260 })
  const inner = `<rect width="1500" height="500" fill="url(#bgC)"/>` + glow(260, 80, 520, '#FFFFFF', 0.6) + glow(1250, 450, 440, '#FF8DC2', 0.45) +
    `<g opacity="0.6">${grpMark(mark)}</g>` +
    sc.map(s => orn(s.name, s.x, s.y, s.size, { color: ['#FF4D9D', '#FF8DC2', '#FFFFFF', '#B79CFF', '#F2C46D'][s.seed % 5], seed: s.seed, rot: s.rot })).join('')
  return sceneO(1500, 500, inner, extra)
}

const grpMark = m => m.replace('<svg ', '<svg x="620" y="120" ')

export default {
  id: 'B-defaults',
  width: 512,
  height: 512,
  duration: 1,
  build({ variant = 'avatar' }) {
    return { avatar, brand, cover }[variant]()
  }
}
