import { C, rect, circ, ell, path, stroke, grp, hl, ic, orn, glow, lin, sceneO } from '../lib/ext-B.mjs'
import { scatter } from '../lib/ornaments.mjs'

const W = 1600
const H = 900

const objs = {
  fashion: () =>
    stroke('M0 -150 L0 -128 M0 -150 C0 -195 42 -195 42 -165', C.gold, 10, 1, 'sm') +
    stroke('M0 -128 L-135 -78 Q-158 -64 -132 -64 L132 -64 Q158 -64 135 -78 L0 -128', C.gold, 10, 1, 'sm') +
    path('M-48 -62 L48 -62 L58 22 L-58 22Z', '#FFFFFF') +
    path('M-58 20 L58 20 L158 192 Q0 220 -158 192Z', C.pink) + hl(-70, 100, 30, 12, -60, 0.45) +
    rect(-62, 8, 124, 24, 11, C.gold, 'sm') + orn('bow', 0, 22, 76, { color: C.lav, seed: 101 }),
  beauty: () =>
    rect(-125, 40, 100, 130, 20, C.gold) + rect(-120, -22, 90, 70, 12, '#FFFFFF') +
    path('M-112 -22 L-112 -92 Q-75 -150 -38 -92 L-38 -22Z', C.pink) + hl(-95, -80, 8, 22, 10, 0.55) +
    rect(70, 55, 34, 130, 17, C.gold) + circ(88, -40, 108, C.gold) + circ(88, -40, 88, '#FFF4F9', 'sm') + hl(55, -75, 30, 12, -40, 0.8) +
    orn('sparkle4', 105, -30, 60, { color: C.rose, seed: 102 }),
  tech: () =>
    stroke('M-170 90 C-170 -150 170 -150 170 90', C.lav, 26, 1, 'sm') +
    rect(-205, 40, 62, 120, 30, C.pink) + rect(143, 40, 62, 120, 30, C.pink) +
    rect(-72, -150, 144, 290, 34, '#FFFFFF') + rect(-56, -128, 112, 246, 22, C.lav, 'sm') + circ(0, -10, 36, '#FFFFFF', 'sm') + ic('heart', 0, -10, 44, C.pink, 2, true) + rect(-24, 126, 48, 6, 3, '#E8D8F0', 'sm'),
  food: () =>
    path('M-95 50 L95 50 L68 175 L-68 175Z', C.pink) + [-46, -8, 30].map(x => stroke(`M${x} 56 L${x * 0.75} 170`, '#FFFFFF', 7, 0.4)).join('') +
    ell(0, 52, 108, 36, '#FFF4F9') + circ(0, 0, 76, '#FFF4F9') + circ(0, -62, 52, C.blush) + circ(0, -105, 30, C.deep) + stroke('M0 -128 Q10 -150 30 -152', C.gold, 6) + hl(-30, -20, 22, 9, -40, 0.8) + orn('pearl', 40, -18, 26, { color: '#FFFFFF', seed: 103 }),
  fitness: () =>
    grp(rect(-190, -16, 380, 32, 16, '#FFFFFF') + rect(-168, -82, 52, 164, 22, C.pink) + rect(-120, -62, 36, 124, 16, C.rose) + rect(116, -82, 52, 164, 22, C.pink) + rect(84, -62, 36, 124, 16, C.rose), 0, -50, -18) +
    orn('heart', 70, 110, 190, { color: C.lav, seed: 104 }) + stroke('M10 108 L50 108 L68 70 L92 150 L108 108 L135 108', '#FFFFFF', 11, 1, 'sm'),
  travel: () =>
    stroke('M-50 -62 V-112 Q-50 -128 -34 -128 H34 Q50 -128 50 -112 V-62', C.gold, 16, 1, 'sm') +
    rect(-125, -66, 250, 210, 40, C.pink) + rect(-78, -66, 26, 210, 6, C.rose, 'sm') + rect(52, -66, 26, 210, 6, C.rose, 'sm') + hl(-85, -30, 26, 10, -40, 0.5) +
    circ(-70, 150, 16, C.deep, 'sm') + circ(70, 150, 16, C.deep, 'sm') +
    circ(135, -130, 78, C.gold) + ic('send', 135, -130, 88, '#FFFFFF', 2),
  gaming: () =>
    path('M-195 40 C-195 -60 -135 -92 -92 -92 L92 -92 C135 -92 195 -60 195 40 C195 135 152 162 112 122 L72 72 L-72 72 L-112 122 C-152 162 -195 135 -195 40Z', C.lav) + hl(-100, -60, 60, 14, -10, 0.5) +
    rect(-132, -14, 90, 28, 12, '#FFFFFF', 'sm') + rect(-101, -45, 28, 90, 12, '#FFFFFF', 'sm') +
    circ(112, -38, 22, C.pink, 'sm') + circ(142, -8, 22, C.gold, 'sm') + circ(82, -8, 22, C.rose, 'sm') + circ(112, 22, 22, '#FFFFFF', 'sm') +
    circ(-38, 30, 24, C.deep, 'sm') + circ(38, 30, 24, C.deep, 'sm') +
    rect(-14, 130, 28, 60, 14, '#FFFFFF').replace('<rect', '<rect opacity="0"'),
  finance: () =>
    rect(60, 70, 40, 80, 12, C.rose) + rect(110, 10, 40, 140, 12, C.pink) + rect(160, -60, 40, 210, 12, C.lav) +
    circ(-80, 10, 122, C.gold) + circ(-80, 10, 92, '#F7D488', 'sm') + ic('dollar', -80, 10, 120, '#B8801F', 2.2) + hl(-130, -60, 40, 14, -40, 0.7) +
    stroke('M50 -70 L100 -120 L130 -92 L190 -160', '#FFFFFF', 12, 1, 'sm') + stroke('M155 -160 L190 -160 L190 -125', '#FFFFFF', 12, 1, 'sm'),
  parenting: () =>
    grp(
      stroke('M80 -20 L145 -120 H190', C.gold, 14, 1, 'sm') + stroke('M-90 80 L-30 140 M60 80 L20 140', C.gold, 10, 1, 'sm') +
      path('M-140 -20 L80 -20 Q80 90 -30 100 Q-140 90 -140 -20Z', '#FFFFFF') +
      path('M-140 -20 A110 110 0 0 1 80 -20Z', C.pink) + hl(-90, -80, 30, 10, -35, 0.5) +
      circ(-80, 150, 36, C.mauve) + circ(30, 150, 36, C.mauve) + circ(-80, 150, 14, '#FFF4F9', 'sm') + circ(30, 150, 14, '#FFF4F9', 'sm'), -50, -10, 0, 0.92) +
    circ(135, 85, 58, C.gold) + circ(95, 38, 24, C.gold) + circ(175, 38, 24, C.gold) + ell(135, 100, 26, 20, '#FFF4F9', 'sm') + circ(118, 72, 6, C.plum, 'sm') + circ(152, 72, 6, C.plum, 'sm') + circ(135, 92, 7, C.mauve, 'sm'),
  automotive: () =>
    path('M-190 40 L-160 -10 Q-130 -30 -90 -35 L-50 -90 Q-40 -105 -20 -105 L80 -105 Q100 -105 110 -90 L150 -35 Q190 -25 195 20 L195 60 Q195 75 180 75 L-175 75 Q-190 75 -190 60Z', C.pink) +
    path('M-38 -84 L-68 -36 L8 -36 L8 -84Z', '#FFF4F9', 'sm') + path('M32 -84 L32 -36 L118 -36 L90 -84Z', '#FFF4F9', 'sm') + hl(-100, -4, 50, 10, -8, 0.5) +
    circ(-100, 82, 48, C.mauve) + circ(-100, 82, 22, '#FFF4F9', 'sm') + circ(110, 82, 48, C.mauve) + circ(110, 82, 22, '#FFF4F9', 'sm') + circ(184, 12, 14, C.gold, 'sm') +
    stroke('M-150 -150 H-70', C.gold, 16, 1, 'sm') + `<circle cx="-166" cy="-150" r="26" fill="none" stroke="${C.gold}" stroke-width="14" filter="url(#sm)"/>` + stroke('M-110 -150 V-122 M-86 -150 V-130', C.gold, 12, 1, 'sm'),
  lifestyle: () =>
    ell(-80, 150, 90, 22, C.lav) + rect(-135, -20, 110, 170, 26, '#FFFFFF') + hl(-115, 20, 8, 40, 0, 0.7) + stroke('M-80 -22 V-48', C.plum, 5) +
    path('M-80 -112 C-112 -72 -102 -42 -80 -42 C-58 -42 -48 -72 -80 -112Z', C.gold) +
    stroke('M70 -20 C70 -108 150 -108 150 -20', C.gold, 14, 1, 'sm') + path('M30 -20 L190 -20 L180 172 L40 172Z', C.pink) + orn('heart', 110, 70, 76, { color: '#FFFFFF', seed: 105 }),
  education: () =>
    grp(
      path('M-100 15 L-100 80 Q0 130 100 80 L100 15 L0 50Z', '#8E3A78') +
      path('M0 -90 L190 -20 L0 50 L-190 -20Z', '#6B2A5C') + hl(-40, -40, 60, 10, 10, 0.3) +
      stroke('M150 -8 L150 70', C.gold, 8) + circ(150, 76, 14, C.gold, 'sm'), 0, -50) +
    rect(-170, 112, 230, 38, 12, C.pink) + rect(-150, 150, 230, 36, 12, C.lav) + rect(-120, 76, 190, 36, 12, C.gold) + stroke('M-155 131 H30', '#FFFFFF', 6, 0.5)
}

const bgs = {
  fashion: ['#FFB3D1', '#FF7DB8', '#FFF4F9'],
  beauty: ['#FFC9DE', '#E58AD3', '#F2C46D'],
  tech: ['#E3D5FF', '#FF9AD0', '#B79CFF'],
  food: ['#FFD9CC', '#FF9DB5', '#FFF4F9'],
  fitness: ['#FF9DC8', '#D6277F', '#F2C46D'],
  travel: ['#E3D5FF', '#FFA6D5', '#FFFFFF'],
  gaming: ['#B79CFF', '#FF4D9D', '#FFB3D1'],
  finance: ['#FFE3B8', '#FF8DC2', '#FFFFFF'],
  parenting: ['#FFE6F1', '#FFB3D1', '#E3D5FF'],
  automotive: ['#FF8DC2', '#9E6BFF', '#FFFFFF'],
  lifestyle: ['#FFD0E4', '#F2B8A8', '#F2C46D'],
  education: ['#EFE2FF', '#FF8DC2', '#F2C46D']
}

const seeds = { fashion: 1, beauty: 2, tech: 3, food: 4, fitness: 5, travel: 6, gaming: 7, finance: 8, parenting: 9, automotive: 10, lifestyle: 11, education: 12 }

export default {
  id: 'B-covers',
  width: W,
  height: H,
  duration: 1,
  build({ variant = 'fashion' }) {
    const [a, b, c] = bgs[variant]
    const extra = lin('bgV', a, b, 35)
    const sc = scatter({ seed: seeds[variant] * 31, n: 16, width: W, height: H, names: ['heart', 'sparkle4', 'pearl', 'bow', 'flower', 'star5'], min: 56, max: 118, margin: 80, avoid: { x: 430, y: 90, w: 740, h: 720 } })
    const dots = Array.from({ length: 36 }, (_, i) => {
      const x = ((i * 337 + seeds[variant] * 91) % 1500) + 50
      const y = ((i * 211 + seeds[variant] * 57) % 800) + 50
      return `<circle cx="${x}" cy="${y}" r="${3 + (i % 3)}" fill="#fff" fill-opacity="${0.35 + (i % 4) * 0.1}"/>`
    }).join('')
    const inner = `<rect width="${W}" height="${H}" fill="url(#bgV)"/>` + glow(330, 150, 620, '#FFFFFF', 0.5) + glow(1300, 780, 560, c, 0.55) + dots +
      circ(800, 450, 330, '#FFFFFF', 'sm').replace(/fill="[^"]*"/, 'fill="#FFFFFF" fill-opacity="0.22"').replace(/filter="[^"]*"/, '') +
      circ(800, 450, 270, '#FFFFFF', 'sm').replace(/fill="[^"]*"/, 'fill="#FFFFFF" fill-opacity="0.2"').replace(/filter="[^"]*"/, '') +
      `<ellipse cx="800" cy="745" rx="300" ry="28" fill="#7A1650" fill-opacity="0.2" filter="url(#bl)"/>` +
      sc.map(s => orn(s.name, s.x, s.y, s.size, { color: ['#FFFFFF', '#FFB3D1', '#F2C46D', '#FF4D9D', '#B79CFF'][s.seed % 5], seed: s.seed, rot: s.rot })).join('') +
      grp(objs[variant](), 800, 440, 0, 1.45)
    return sceneO(W, H, inner, extra)
  }
}
