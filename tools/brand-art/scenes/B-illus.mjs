import { C, rect, circ, ell, path, stroke, grp, hl, ground, ic, orn, glow, sceneT } from '../lib/ext-B.mjs'

const frame = (inner, tint) => glow(400, 410, 330, tint || '#FFD9EA', 0.75) + ground(400, 700, 220, 20) + inner

const coinAt = (x, y, r, seedless = 0) => circ(x, y, r, C.gold) + circ(x, y, r * 0.74, '#F7D488', 'sm').replace(/filter="[^"]*"/, '') + hl(x - r * 0.35, y - r * 0.45, r * 0.3, r * 0.12, -35, 0.7)

const scenes = {
  kyc: () => frame(
    path('M400 110 L630 195 L630 400 C630 540 530 635 400 695 C270 635 170 540 170 400 L170 195Z', C.pink) +
    path('M400 160 L585 228 L585 400 C585 510 505 590 400 640 C295 590 215 510 215 400 L215 228Z', C.blush, 'sm') +
    hl(290, 240, 70, 20, -40, 0.55) +
    stroke('M310 400 L375 465 L505 330', '#B02266', 44, 0.35) +
    stroke('M310 392 L375 457 L505 322', '#FFFFFF', 44, 1, 'sm') +
    orn('sparkle4', 655, 130, 90, { color: C.gold, seed: 51 }) + orn('sparkle4', 130, 320, 56, { color: '#FFFFFF', seed: 52 }) +
    orn('pearl', 150, 660, 52, { color: '#FFFFFF', seed: 53 }) + orn('heart', 665, 610, 64, { color: C.rose, seed: 54, rot: 14 }) + orn('bow', 400, 118, 100, { color: C.lav, seed: 55 })
  ),
  payout: () => frame(
    [0, 45, 90, 135, 180, 225, 270, 315].map(a => grp(rect(-5, -300, 10, 60, 5, C.gold, 'sm').replace(/filter="[^"]*"/, ''), 400, 400, a)).join('') +
    circ(400, 400, 170, C.gold) + circ(400, 400, 130, '#F7D488', 'sm').replace(/filter="[^"]*"/, '') + hl(330, 320, 54, 18, -40, 0.7) +
    circ(400, 400, 98, C.pink, 'sm') + ic('check', 400, 402, 120, '#FFFFFF', 3.4) +
    coinAt(160, 220, 50) + coinAt(650, 250, 40) + coinAt(640, 600, 54) + coinAt(150, 590, 38) +
    orn('sparkle4', 300, 110, 60, { color: '#FFFFFF', seed: 56 }) + orn('sparkle4', 530, 120, 70, { color: C.lav, seed: 57 }) +
    orn('heart', 400, 690, 56, { color: C.rose, seed: 58, rot: 8 }) + orn('confetti', 90, 400, 40, { color: C.rose, seed: 1 }) + orn('confetti', 715, 430, 40, { color: C.lav, seed: 2 })
  ),
  apply: () => frame(
    orn('heart', 400, 440, 400, { color: C.blush, seed: 59, rot: -8 }) +
    stroke('M120 640 C200 520 260 620 340 520', C.gold, 12, 0.95).replace('stroke-linecap="round"', 'stroke-linecap="round" stroke-dasharray="2 26"') +
    grp(
      path('M-230 -20 L230 -150 L60 170 L-10 40Z', C.pink) +
      path('M-10 40 L230 -150 L-40 100Z', C.deep, 'sm') +
      path('M-10 40 L-40 100 L-60 50Z', C.rose, 'sm') +
      hl(-80, -50, 60, 14, -15, 0.5), 400, 360, 0, 1.15) +
    orn('sparkle4', 650, 150, 84, { color: C.gold, seed: 60 }) + orn('sparkle4', 140, 250, 54, { color: '#FFFFFF', seed: 61 }) +
    orn('pearl', 660, 600, 50, { color: '#FFFFFF', seed: 62 }) + orn('bow', 160, 560, 90, { color: C.lav, seed: 63, rot: -16 }) + ic('check', 560, 560, 70, '#FFFFFF', 3.2).replace('<svg', '<svg opacity="0"')
  ),
  credits: () => frame(
    [0, 1, 2, 3, 4].map(i => ell(400, 610 - i * 58, 170, 44, C.gold) + `<rect x="230" y="${562 - i * 58}" width="340" height="50" fill="#E6AE55"/>` + ell(400, 562 - i * 58, 170, 44, C.gold, 'sm')).join('') +
    ell(400, 330, 170, 44, '#F7D488', 'sm') +
    orn('sparkle4', 400, 330, 110, { color: '#FFFFFF', seed: 64 }).replace('clay', '') +
    coinAt(610, 230, 52) + coinAt(180, 260, 42) +
    orn('sparkle4', 650, 120, 70, { color: C.lav, seed: 65 }) + orn('sparkle4', 140, 140, 50, { color: '#FFFFFF', seed: 66 }) +
    orn('heart', 640, 600, 60, { color: C.rose, seed: 67, rot: 12 }) + orn('pearl', 150, 560, 46, { color: '#FFFFFF', seed: 68 })
  ),
  social: () => frame(
    stroke('M300 420 L500 420', C.gold, 30, 1, 'sm') +
    circ(250, 400, 150, C.pink) + hl(190, 320, 50, 16, -40, 0.5) + ic('camera', 250, 400, 140, '#FFFFFF', 1.7) +
    circ(550, 400, 150, C.lav) + hl(490, 320, 50, 16, -40, 0.5) + ic('play', 556, 400, 130, '#FFFFFF', 1.7, true) +
    circ(400, 400, 58, C.gold) + ic('link', 400, 400, 68, '#FFFFFF', 2.6) +
    orn('heart', 400, 215, 78, { color: C.rose, seed: 69, rot: 10 }) +
    orn('sparkle4', 665, 160, 72, { color: C.gold, seed: 70 }) + orn('sparkle4', 130, 190, 52, { color: '#FFFFFF', seed: 71 }) +
    orn('pearl', 400, 640, 50, { color: '#FFFFFF', seed: 72 })
  ),
  hashtag: () => frame(
    grp(rect(-28, -190, 56, 380, 28, C.pink), 320, 390, 8) + grp(rect(-28, -190, 56, 380, 28, C.pink), 480, 390, 8) +
    grp(rect(-210, -28, 420, 56, 28, C.rose), 400, 330, 0) + grp(rect(-210, -28, 420, 56, 28, C.rose), 400, 470, 0) +
    hl(300, 240, 40, 12, -75, 0.55) +
    stroke('M140 650 L300 560 L400 610 L620 400', C.gold, 26, 1, 'sm') +
    path('M650 370 L690 470 L590 450Z', C.gold, 'sm').replace('<path', '<path transform="rotate(-10 640 430)"') +
    orn('sparkle4', 655, 170, 84, { color: C.lav, seed: 73 }) + orn('sparkle4', 130, 220, 54, { color: '#FFFFFF', seed: 74 }) +
    orn('heart', 150, 520, 62, { color: C.rose, seed: 75, rot: -12 }) + orn('pearl', 665, 640, 48, { color: '#FFFFFF', seed: 76 })
  )
}

export default {
  id: 'B-illus',
  width: 800,
  height: 800,
  duration: 1,
  build({ variant = 'kyc' }) {
    return sceneT(800, 800, scenes[variant]())
  }
}
