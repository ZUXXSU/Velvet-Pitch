import { logo } from '../lib/tokens.mjs'
import { doc, abs } from '../lib/layout.mjs'
import { icon } from '../lib/icons.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'
import { runtimeHelpers } from '../lib/ext-D.mjs'

export default {
  id: 'D-payout',
  width: 800,
  height: 800,
  duration: 3,
  build() {
    const badge = `<div class="abs pb" style="left:285px;top:285px;width:230px;height:230px;border-radius:50%;background:linear-gradient(135deg,#FF7DB8,#D6277F);border:8px solid #fff;box-shadow:0 18px 44px rgba(214,39,127,0.45),inset 0 5px 0 rgba(255,255,255,0.5);display:flex;align-items:center;justify-content:center">${icon('check', { size: 124, color: '#fff', stroke: 3.2 })}</div><div class="abs pr" style="left:285px;top:285px;width:230px;height:230px;border-radius:50%;border:8px solid #F2C46D;opacity:0"></div>`
    let coins = ''
    for (let i = 0; i < 12; i++) coins += ornamentEl(i % 3 === 2 ? 'heart' : 'coin', { x: 400, y: 400, size: 70 + (i % 3) * 14, clay: true, color: i % 3 === 2 ? '#FF8DC2' : '#F2C46D', seed: i + 2, cls: 'co', style: `--i:${i}` })
    const sp = [[130, 150, 80], [680, 170, 64], [660, 650, 88], [150, 640, 60]].map(([x, y, s], i) => ornamentEl('sparkle4', { x, y, size: s, color: i % 2 ? '#FF8DC2' : logo.star, cls: 'sp' })).join('')
    return doc({ width: 800, height: 800, theme: 'light', transparent: true, body: `<script>${runtimeHelpers}</script>` + coins + badge + sp })
  },
  timeline(VP, tl) {
    const qa = s => Array.from(document.querySelectorAll(s))
    VP.popIn(tl, document.querySelector('.pb'), { at: 0.1, dur: 0.6, easing: VP.css.backBig, rot: -50 })
    D.ring(tl, document.querySelector('.pr'), { at: 0.3, dur: 0.9, from: 1, to: 2.3 })
    qa('.co').forEach((el, k) => {
      const ang = (k / 12) * Math.PI * 2 + 0.25
      const sp = 300 + (k % 4) * 70
      D.arc(tl, el, { at: 0.3 + (k % 3) * 0.04, dur: 1.9, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 220, g: 620, spin: (k % 2 ? 1 : -1) * 540 })
    })
    VP.confettiBurst(tl, document.querySelector('#root'), { n: 44, seed: 4, at: 0.3, dur: 2.0, x: 400, y: 400, angle: [-Math.PI, Math.PI], speed: [260, 620], gravity: 500, size: [9, 18] })
    qa('.sp').forEach((el, k) => {
      VP.popIn(tl, el, { at: 0.5 + k * 0.15, dur: 0.5, rot: -90 })
      VP.twinkle(tl, el, { at: 1.1 + k * 0.15, period: 1, phase: k * 0.25, min: 0.5 })
    })
  }
}
