import { C, rect, circ, ell, path, flat, stroke, grp, hl, ground, ic, orn, glow, sceneT } from '../lib/ext-B.mjs'

const frame = (inner, tint) => glow(400, 410, 330, tint || '#FFD9EA', 0.75) + ground(400, 690, 230, 20) + inner

const heartD = 'M0 40 C-42 14 -50 -14 -31 -31 C-17 -43 -2 -35 0 -22 C2 -35 17 -43 31 -31 C50 -14 42 14 0 40Z'

const scenes = {
  campaigns: () => frame(
    rect(262, 495, 72, 140, 28, C.lav) +
    rect(150, 372, 70, 78, 24, C.gold) +
    path('M215 330 L495 200 Q545 180 545 235 L545 585 Q545 640 495 615 L215 490 Q180 475 180 440 L180 370 Q180 345 215 330Z', C.pink) +
    hl(300, 330, 58, 14, -24, 0.55) +
    ell(545, 410, 42, 188, C.rose) + ell(552, 410, 26, 150, C.blush, 'sm') +
    stroke('M610 330 Q660 410 610 490', C.gold, 16, 0.95) + stroke('M652 270 Q735 410 652 550', C.lav, 16, 0.85) +
    orn('bow', 245, 305, 140, { color: C.lav, seed: 4 }) +
    orn('sparkle4', 650, 160, 80, { color: C.gold, seed: 2 }) + orn('sparkle4', 130, 230, 54, { color: '#FFFFFF', seed: 3 }) +
    orn('heart', 690, 640, 74, { color: C.rose, seed: 5, rot: 14 }) + orn('pearl', 120, 560, 46, { color: '#FFFFFF', seed: 6 })
  ),
  applications: () => frame(
    rect(170, 290, 460, 330, 38, '#FFFFFF') +
    path('M170 330 Q170 290 210 290 L590 290 Q630 290 630 330 L400 500Z', C.blush, 'sm') +
    path('M170 590 L330 450 M630 590 L470 450', 'none', 'sm').replace(/fill="url\([^)]*\)"/, 'fill="none"') +
    stroke('M185 600 L340 455 M615 600 L460 455', '#FFB3D1', 8, 0.8) +
    orn('heart', 400, 400, 210, { color: C.pink, seed: 7, rot: -6 }) +
    ic('check', 400, 396, 96, '#FFFFFF', 3.4) +
    orn('sparkle4', 640, 200, 76, { color: C.gold, seed: 8 }) + orn('sparkle4', 150, 250, 50, { color: '#FFFFFF', seed: 9 }) +
    orn('pearl', 665, 640, 48, { color: '#FFFFFF', seed: 10 }) + orn('bow', 200, 300, 90, { color: C.lav, seed: 11, rot: -20 })
  ),
  applicants: () => frame(
    circ(220, 470, 96, C.lav) + ic('user', 220, 470, 96, '#fff', 2.2) +
    circ(580, 470, 96, C.gold) + ic('user', 580, 470, 96, '#fff', 2.2) +
    circ(400, 380, 136, C.pink) + hl(350, 320, 44, 16, -35, 0.5) + ic('user', 400, 380, 150, '#fff', 2) +
    orn('heart', 520, 215, 90, { color: C.rose, seed: 12, rot: 14 }) + orn('heart', 280, 230, 64, { color: C.blush, seed: 13, rot: -14 }) +
    orn('sparkle4', 665, 270, 66, { color: C.gold, seed: 14 }) + orn('sparkle4', 135, 330, 48, { color: '#FFFFFF', seed: 15 }) +
    orn('pearl', 400, 610, 52, { color: '#FFFFFF', seed: 16 })
  ),
  notifications: () => frame(
    circ(400, 590, 48, C.gold) +
    path('M400 195 C290 195 262 292 262 382 L262 470 L205 540 L595 540 L538 470 L538 382 C538 292 510 195 400 195Z', C.pink) +
    hl(330, 290, 56, 20, -50, 0.5) +
    circ(400, 178, 30, C.rose, 'sm') +
    rect(205, 520, 390, 32, 16, C.deep, 'sm') +
    orn('bow', 530, 250, 150, { color: C.lav, seed: 17, rot: 12 }) +
    ic('bell', 400, 400, 84, '#FFFFFF', 1.8, false).replace('<svg', '<svg opacity="0.0"') +
    orn('sparkle4', 640, 140, 70, { color: C.gold, seed: 18 }) + orn('sparkle4', 150, 220, 52, { color: '#FFFFFF', seed: 19 }) +
    orn('heart', 150, 540, 64, { color: C.rose, seed: 20, rot: -14 }) +
    stroke('M600 330 Q650 380 600 430', C.gold, 14, 0.9) + stroke('M200 330 Q150 380 200 430', C.gold, 14, 0.9)
  ),
  payouts: () => frame(
    [0, 1, 2, 3].map(i => ell(260, 590 - i * 56, 112, 30, C.gold) + `<rect x="148" y="${540 - i * 56}" width="224" height="50" fill="${'#E6AE55'}"/>` + ell(260, 540 - i * 56, 112, 30, C.gold, 'sm')).join('') +
    ic('dollar', 260, 372, 70, '#B8801F', 2.4).replace('<svg', '<svg opacity="0.0"') +
    rect(380, 380, 260, 240, 52, C.pink) + hl(450, 420, 60, 18, -25, 0.5) +
    path('M380 440 Q380 380 440 380 L580 380 Q640 380 640 440Z', C.deep, 'sm') +
    circ(510, 440, 28, '#FFFFFF', 'sm') +
    orn('coin', 540, 250, 130, { color: C.gold, seed: 21 }) +
    orn('sparkle4', 650, 160, 66, { color: C.lav, seed: 22 }) + orn('sparkle4', 150, 300, 50, { color: '#FFFFFF', seed: 23 }) +
    orn('heart', 580, 590, 56, { color: '#FFFFFF', seed: 24, rot: 10 })
  ),
  invoices: () => frame(
    path('M240 130 L560 130 Q580 130 580 150 L580 640 L540 615 L500 640 L460 615 L420 640 L380 615 L340 640 L300 615 L260 640 L220 615 L220 150 Q220 130 240 130Z', '#FFFFFF') +
    rect(270, 190, 150, 22, 11, C.blush, 'sm') +
    [0, 1, 2].map(i => rect(270, 260 + i * 62, 260, 18, 9, '#F3D6E4', 'sm')).join('') +
    rect(270, 470, 140, 20, 10, C.rose, 'sm') + rect(440, 470, 90, 20, 10, C.pink, 'sm') +
    circ(440, 560, 0.1, '#fff', 'sm') +
    orn('pearl', 545, 150, 96, { color: '#FFFFFF', seed: 25 }) +
    orn('coin', 210, 560, 120, { color: C.gold, seed: 26 }) +
    orn('sparkle4', 660, 300, 70, { color: C.gold, seed: 27 }) + orn('heart', 640, 560, 70, { color: C.rose, seed: 28, rot: 12 }) +
    orn('bow', 300, 160, 100, { color: C.pink, seed: 29, rot: -10 })
  ),
  portfolio: () => frame(
    grp(rect(-120, -150, 240, 300, 28, '#FFFFFF') + rect(-100, -130, 200, 190, 18, C.lav) + ic('image', 0, -35, 90, '#fff', 1.8) + rect(-60, 85, 120, 16, 8, C.blush, 'sm'), 250, 330, -12) +
    grp(rect(-120, -150, 240, 300, 28, '#FFFFFF') + rect(-100, -130, 200, 190, 18, C.rose) + ic('heart', 0, -35, 90, '#fff', 1.8, true) + rect(-60, 85, 120, 16, 8, C.blush, 'sm'), 540, 310, 9) +
    rect(240, 440, 320, 210, 48, C.pink) + hl(300, 480, 60, 16, -20, 0.5) +
    rect(330, 410, 90, 50, 18, C.deep, 'sm') +
    circ(400, 545, 78, '#FFFFFF') + circ(400, 545, 56, C.lav) + hl(380, 520, 18, 10, -30, 0.7) +
    circ(520, 480, 12, C.gold, 'sm') +
    orn('sparkle4', 665, 160, 78, { color: C.gold, seed: 30 }) + orn('sparkle4', 130, 190, 54, { color: '#FFFFFF', seed: 31 }) +
    orn('heart', 650, 600, 62, { color: C.rose, seed: 32, rot: 12 }) + orn('pearl', 140, 600, 48, { color: '#FFFFFF', seed: 33 })
  ),
  search: () => frame(
    rect(450, 470, 90, 250, 42, C.gold).replace('<rect', '<rect transform="rotate(-42 495 595)"') +
    circ(350, 340, 170, C.pink) + circ(350, 340, 134, '#FFF4F9', 'sm') +
    hl(300, 270, 50, 18, -40, 0.7) +
    grp(`<path d="${heartD}" fill="${C.rose}"/>`, 350, 345, 0, 2.3) +
    orn('sparkle4', 640, 170, 76, { color: C.gold, seed: 34 }) + orn('sparkle4', 130, 560, 52, { color: '#FFFFFF', seed: 35 }) +
    orn('pearl', 680, 600, 50, { color: '#FFFFFF', seed: 36 }) + orn('bow', 160, 190, 90, { color: C.lav, seed: 37, rot: -14 })
  ),
  error: () => frame(
    `<defs><clipPath id="cl"><path d="M-110 -110 L6 -110 L-10 -40 L18 0 L-8 46 L10 110 L-110 110Z"/></clipPath><clipPath id="cr"><path d="M120 -110 L6 -110 L-10 -40 L18 0 L-8 46 L10 110 L120 110Z"/></clipPath></defs>` +
    grp(`<g clip-path="url(#cl)">${path(heartD, C.pink)}</g>`, 392, 372, -5, 5.2) +
    grp(`<g clip-path="url(#cr)">${path(heartD, C.pink)}</g>`, 418, 382, 6, 5.2) +
    grp(rect(-120, -34, 240, 68, 30, C.gold) + rect(-120, -34, 240, 68, 30, '#FFFFFF').replace('fill="url(#gffffff)"', 'fill="none"') + [-70, -30, 10, 50].map(x => `<circle cx="${x + 10}" cy="-9" r="5" fill="#B8801F" fill-opacity="0.55"/><circle cx="${x + 10}" cy="13" r="5" fill="#B8801F" fill-opacity="0.55"/>`).join(''), 400, 395, -32) +
    orn('sparkle4', 650, 150, 70, { color: C.lav, seed: 38 }) + orn('sparkle4', 140, 560, 52, { color: '#FFFFFF', seed: 39 }) +
    orn('pearl', 150, 200, 50, { color: '#FFFFFF', seed: 40 }) + circ(655, 590, 56, C.lav) + ic('alert', 655, 590, 64, '#FFFFFF', 2.4)
  ),
  offline: () => frame(
    ell(400, 560, 250, 40, '#E9E0FF', 'sm').replace('filter="url(#sm)"', '') +
    circ(300, 440, 110, '#FFFFFF') + circ(450, 400, 140, '#FFFFFF') + circ(560, 480, 90, '#FFFFFF') + rect(190, 440, 460, 150, 75, '#FFFFFF') +
    hl(400, 300, 70, 20, -30, 0.55) +
    stroke('M300 400 Q400 330 500 400', C.lav, 20) + stroke('M338 440 Q400 395 462 440', C.rose, 20) + circ(400, 490, 18, C.pink, 'sm') +
    stroke('M300 330 L520 560', '#FFFFFF', 46) + stroke('M300 330 L520 560', C.deep, 22, 1, 'sm') +
    orn('sparkle4', 650, 190, 76, { color: C.gold, seed: 41 }) + orn('sparkle4', 140, 250, 54, { color: '#FFFFFF', seed: 42 }) +
    orn('heart', 640, 640, 60, { color: C.rose, seed: 43, rot: 12 }) + orn('pearl', 150, 620, 46, { color: '#FFFFFF', seed: 44 })
  )
}

export default {
  id: 'B-empty',
  width: 800,
  height: 800,
  duration: 1,
  build({ variant = 'campaigns' }) {
    return sceneT(800, 800, scenes[variant]())
  }
}
