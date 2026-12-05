import { logo } from '../lib/tokens.mjs'
import { wordmark, logoMark } from '../lib/glyphs.mjs'
import { doc, abs, text, glassCard, chip, avatar, creatorCard, notification, pill } from '../lib/layout.mjs'
import { theme as getTheme } from '../lib/tokens.mjs'
import { icon } from '../lib/icons.mjs'
import { ornamentEl, ornamentSvg } from '../lib/ornaments.mjs'
import { glitterField, runtimeHelpers } from '../lib/ext-D.mjs'

const W = 1920
const H = 1080
const bgs = [
  'linear-gradient(180deg,#FFB3D1 0%,#FFDDEB 45%,#EFE2FF 100%)',
  'linear-gradient(160deg,#EFE2FF 0%,#FFDDEB 50%,#FFB3D1 100%)',
  'linear-gradient(200deg,#FFEBCF 0%,#FFD6E6 48%,#FFB3D1 100%)',
  'linear-gradient(180deg,#FF9CC8 0%,#FFC4DD 48%,#FFE9F3 100%)'
]
const titles = [
  ['Brands post', 'a <em>campaign</em>'],
  ['Creators', '<em>apply</em>'],
  ['We approve', '&amp; <em>track</em>'],
  ['Everyone', 'gets <em>paid</em>']
]
const subs = [
  'Set the brief, budget and slots in minutes.',
  'Pitch with a tap. Credits keep applications focused.',
  'Review pitches, approve, and watch results live.',
  'GST-ready invoices and UTR-tracked payouts.'
]
const icons = ['megaphone', 'users', 'chart', 'wallet']

function words(lines, i) {
  let k = 0
  return lines.map(l => `<div class="tl" style="white-space:nowrap">${l.split(' ').map(w => `<span class="w w${i}" style="display:inline-block;margin-right:0.26em">${w.replace('<em>', '<i class="ac">').replace('</em>', '</i>')}</span>`).join('')}</div>`).join('')
}

function left(i, p) {
  const dots = [0, 1, 2, 3].map(d => `<div class="abs dot${i}" style="left:${140 + d * 34 + (d > i ? 72 : 0)}px;top:946px;width:${d === i ? 90 : 18}px;height:18px;border-radius:9px;background:${d === i ? 'linear-gradient(90deg,#FF4D9D,#D6277F)' : 'rgba(214,39,127,0.28)'}"></div>`).join('')
  return `<div class="abs bdg${i}" style="left:140px;top:236px;width:112px;height:112px;border-radius:50%;background:linear-gradient(135deg,#FF4D9D,#D6277F);box-shadow:0 14px 34px rgba(255,77,157,0.4),inset 0 3px 0 rgba(255,255,255,0.5);display:flex;align-items:center;justify-content:center">${icon(icons[i], { size: 58, color: '#fff', stroke: 2 })}</div>` +
    chip({ label: `Step ${i + 1} of 4`, x: 278, y: 270, size: 26, theme: 'light', cls: `stp${i}` }) +
    `<div class="abs ttl${i}" style="left:140px;top:392px;width:840px;font-family:'Fraunces',serif;font-weight:600;font-size:112px;line-height:1.06;color:${p.onSurface}">${words(titles[i], i)}</div>` +
    text(subs[i], { x: 140, y: 690, w: 760, size: 36, color: p.onSurfaceVariant, lh: 1.35, cls: `sub${i}` }) + dots
}

function panel1(p) {
  const hero = `<div class="abs" style="left:0;top:0;width:740px;height:250px;background:linear-gradient(135deg,#FF4D9D,#B79CFF)"><div class="abs" style="right:34px;top:30px;width:150px;height:150px">${ornamentSvg('bow', { size: 150, clay: true, color: '#FFFFFF', seed: 3 })}</div><div class="abs" style="left:40px;top:40px;width:70px;height:70px">${ornamentSvg('sparkle4', { size: 70, color: '#FFFFFF' })}</div></div>`
  const chips = `<div class="abs" style="left:40px;top:470px;width:660px;display:flex;flex-wrap:wrap;gap:14px">${chip({ label: 'Paid', active: true, size: 28, cls: 'c1' })}${chip({ label: 'Barter', size: 28, color: '#EBD9FF', cls: 'c2' })}${chip({ label: '5 slots', size: 28, cls: 'c3' })}${chip({ label: 'Deadline 12 Dec', size: 28, cls: 'c4' })}</div>`
  const inner = hero + `<div class="abs bavatar" style="left:40px;top:216px">${avatar({ size: 76, ring: true, initial: 'R', seed: 4 })}</div>` + text('Rosé Atelier', { x: 136, y: 238, size: 30, weight: 700, theme: 'light', cls: 'bname' }) + text('<span class="typ"></span>', { x: 40, y: 318, w: 660, size: 50, weight: 600, font: 'display', theme: 'light' }) + text('Short reels for the new skincare drop.', { x: 40, y: 392, w: 660, size: 28, color: p.onSurfaceVariant, cls: 'desc' }) + chips + text('Budget per creator', { x: 40, y: 598, size: 24, color: p.onSurfaceVariant, cls: 'budl' }) + text('<span class="bud">₹0</span>', { x: 40, y: 632, size: 76, weight: 700, font: 'display', color: p.primary, cls: 'budv' }) + pill({ label: 'Post campaign', x: 390, y: 626, w: 310, h: 92, size: 28, cls: 'cta', icon: 'send' })
  const orn = ornamentEl('heart', { x: 1000, y: 170, size: 110, clay: true, color: '#FF4D9D', cls: 'fl', seed: 5 }) + ornamentEl('sparkle4', { x: 1800, y: 200, size: 90, color: '#FFFFFF', cls: 'fl' }) + ornamentEl('pearl', { x: 1830, y: 900, size: 80, clay: true, color: '#FFFFFF', cls: 'fl' }) + ornamentEl('sparkle4', { x: 990, y: 880, size: 70, color: '#B79CFF', cls: 'fl' })
  return glassCard({ x: 1040, y: 150, w: 740, h: 780, r: 38, theme: 'light', inner, cls: 'card1' }) + orn
}

function panel2(p) {
  const specs = [
    { name: 'Maya Rose', handle: '@mayarose', stats: ['128K', '6.4%', '4.9'], seed: 2 },
    { name: 'Aria Bloom', handle: '@ariabloom', stats: ['86K', '7.1%', '4.8'], seed: 5 },
    { name: 'Zoya Khan', handle: '@zoyakhan', stats: ['212K', '5.2%', '5.0'], seed: 7 }
  ]
  const cards = specs.map((s, i) => `<div class="abs cc" style="left:${1010 + i * 262}px;top:170px;width:264px;height:343px">${`<div style="transform:scale(0.66);transform-origin:0 0;position:absolute;left:0;top:0">${creatorCard({ w: 400, h: 520, theme: 'light', ...s })}</div>`}</div>`).join('')
  const sel = `<div class="abs selring" style="left:1262px;top:162px;width:280px;height:359px;border-radius:30px;border:7px solid #FF4D9D;box-shadow:0 0 0 8px rgba(255,77,157,0.18)"></div>`
  const cred = `<div class="abs credit" style="left:1010px;top:580px;height:100px;padding:0 34px 0 26px;border-radius:999px;background:rgba(255,255,255,0.86);box-shadow:0 14px 36px rgba(255,77,157,0.22);display:flex;align-items:center;gap:16px;font-family:'Figtree',sans-serif;font-weight:700;font-size:32px;color:${p.ink}"><span style="display:block;width:56px;height:56px">${ornamentSvg('coin', { size: 56, clay: true, color: '#F2C46D', seed: 9 })}</span><span>Credits</span><span class="cn" style="font-family:'Fraunces',serif;font-size:44px;color:${p.primary}">12</span></div>`
  const btn = `<div class="abs apply" style="left:1330px;top:580px;width:470px;height:100px;border-radius:999px;background:linear-gradient(135deg,#FF4D9D,#D6277F);box-shadow:0 14px 34px rgba(255,77,157,0.4),inset 0 2px 0 rgba(255,255,255,0.45);display:flex;align-items:center;justify-content:center;font-family:'Figtree',sans-serif;font-weight:700;font-size:34px;color:#fff"><span class="al">Apply to campaign</span></div><div class="abs rip" style="left:1480px;top:580px;width:170px;height:100px;border-radius:999px;border:6px solid #FF4D9D;opacity:0"></div>`
  const note = notification({ x: 1010, y: 760, w: 790, h: 130, theme: 'light', title: 'Application sent', body: 'Rosé Atelier will review your pitch', ic: 'check' }).replace('card ', 'card note ')
  return cards + sel + cred + btn + note
}

function panel3(p) {
  const rows = [['Maya Rose', 'Reel', 2], ['Aria Bloom', 'Story', 5], ['Zoya Khan', 'Post', 7]]
  const rowHtml = rows.map((r, i) => `<div class="abs arow" style="left:28px;top:${30 + i * 84}px;width:744px;height:70px">${avatar({ size: 62, x: 0, y: 4, seed: r[2], initial: r[0][0], theme: 'light' })}${text(r[0], { x: 82, y: 10, size: 30, weight: 700, theme: 'light' })}${chip({ label: r[1], x: 290, y: 14, size: 20, theme: 'light' })}<div class="abs apv" style="left:520px;top:12px;opacity:0">${chip({ label: 'Approved', x: 0, y: 0, size: 22, theme: 'light', color: '#D7F5E6', style: 'color:#0E7A47' })}</div><div class="abs ckr" style="left:670px;top:4px;width:62px;height:62px;border-radius:50%;border:4px solid #F3D3E3"></div><div class="abs ck" style="left:670px;top:4px;width:62px;height:62px;border-radius:50%;background:linear-gradient(135deg,#34D399,#17B26A);display:flex;align-items:center;justify-content:center">${icon('check', { size: 36, color: '#fff', stroke: 3 })}</div></div>`).join('')
  const appr = glassCard({ x: 1000, y: 100, w: 800, h: 290, r: 34, theme: 'light', inner: rowHtml, cls: 'apprc' })
  const pts = [[0, 150], [70, 128], [140, 138], [210, 96], [280, 112], [350, 70], [420, 84], [490, 40], [560, 56], [640, 14]]
  const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0] + 20} ${q[1] + 20}`).join(' ')
  const area = `${d} L660 190 L20 190 Z`
  const chartSvg = `<svg class="abs" style="left:50px;top:80px" width="700" height="200" viewBox="0 0 700 200"><defs><linearGradient id="chg" x1="0" x2="1"><stop offset="0" stop-color="#FF4D9D"/><stop offset="1" stop-color="#B79CFF"/></linearGradient><linearGradient id="cha" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4D9D" stop-opacity="0.32"/><stop offset="1" stop-color="#FF4D9D" stop-opacity="0"/></linearGradient></defs><path class="charea" d="${area}" fill="url(#cha)" opacity="0"/><path class="chline" d="${d}" fill="none" stroke="url(#chg)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/><circle class="chdot" cx="660" cy="34" r="13" fill="#fff" stroke="#FF4D9D" stroke-width="6" opacity="0"/></svg>`
  const chart = glassCard({ x: 1000, y: 416, w: 800, h: 300, r: 34, theme: 'light', inner: text('Reach this week', { x: 34, y: 26, size: 28, weight: 700, theme: 'light' }) + chip({ label: '+24%', x: 650, y: 26, size: 22, theme: 'light', color: '#D7F5E6', style: 'color:#0E7A47' }) + chartSvg, cls: 'chartc' })
  const post = (x, label, who, k) => glassCard({ x, y: 742, w: 386, h: 176, r: 30, theme: 'light', cls: `post post${k}`, inner: `<div class="abs" style="left:20px;top:20px;width:136px;height:136px;border-radius:24px;background:linear-gradient(135deg,${k ? '#B79CFF,#FF8DC2' : '#FF8DC2,#F2C46D'});display:flex;align-items:center;justify-content:center">${icon('play', { size: 58, color: '#fff', stroke: 2, solid: true })}</div>${text(`${who}'s ${label}`, { x: 176, y: 20, size: 24, weight: 700, theme: 'light' })}${text(`<span class="vw${k}">0</span>`, { x: 176, y: 56, size: 46, weight: 700, font: 'display', theme: 'light' })}${text('views', { x: 176, y: 108, size: 20, color: p.onSurfaceVariant, theme: 'light' })}<div class="abs" style="left:176px;top:132px;display:flex;align-items:center;gap:8px">${icon('heart', { size: 24, color: '#FF4D9D', solid: true })}${text(`<span class="lk${k}">0</span>`, { size: 22, weight: 700, theme: 'light' })}</div>` })
  return appr + chart + post(1000, 'reel', 'Maya', 0) + post(1414, 'story', 'Aria', 1)
}

function panel4(p) {
  const inv = glassCard({ x: 1000, y: 110, w: 800, h: 190, r: 34, theme: 'light', cls: 'invc', inner: `<div class="abs" style="left:28px;top:34px;width:84px;height:84px;border-radius:26px;background:${p.accentSoft};display:flex;align-items:center;justify-content:center">${icon('receipt', { size: 46, color: p.primary, stroke: 2 })}</div>${text('Invoice #2041', { x: 134, y: 30, size: 34, weight: 700, theme: 'light' })}${text('Rosé Atelier · Summer glow launch', { x: 134, y: 78, size: 24, color: p.onSurfaceVariant, theme: 'light' })}${text('₹48,000', { x: 500, y: 30, w: 272, size: 46, weight: 700, font: 'display', align: 'right', theme: 'light' })}${chip({ label: 'GST 18% · ₹8,640', x: 28, y: 126, size: 20, theme: 'light', cls: 'gstc' })}${chip({ label: 'Due today', x: 290, y: 126, size: 20, theme: 'light', color: '#FFE3A8', cls: 'duec' })}` })
  const pay = glassCard({ x: 1000, y: 340, w: 800, h: 520, r: 38, theme: 'light', cls: 'payc', inner: text('Payout to Maya Rose', { x: 40, y: 36, size: 28, color: p.onSurfaceVariant, theme: 'light' }) + text('<span class="amt">₹0</span>', { x: 40, y: 82, size: 112, weight: 700, font: 'display', color: p.primary, theme: 'light' }) + chip({ label: 'GST ₹8,640 included', x: 40, y: 270, size: 26, theme: 'light', cls: 'pc1' }) + chip({ label: 'UTR 4021 9988 1305', x: 40, y: 344, size: 26, theme: 'light', cls: 'pc2', color: '#EBD9FF' }) + chip({ label: 'Paid', x: 40, y: 418, size: 28, theme: 'light', cls: 'pc3', color: '#D7F5E6', style: 'color:#0E7A47' }) + `<div class="abs" style="left:420px;top:424px;width:340px">${text('Settled in 2 minutes', { size: 24, color: p.onSurfaceVariant, theme: 'light', align: 'right', cls: 'settle' })}</div>` })
  const badge = `<div class="abs pbadge" style="left:1535px;top:420px;width:170px;height:170px;border-radius:50%;background:linear-gradient(135deg,#34D399,#17B26A);box-shadow:0 16px 40px rgba(23,178,106,0.45),inset 0 4px 0 rgba(255,255,255,0.5);display:flex;align-items:center;justify-content:center">${icon('check', { size: 98, color: '#fff', stroke: 3.2 })}</div><div class="abs prip" style="left:1535px;top:420px;width:170px;height:170px;border-radius:50%;border:8px solid #34D399;opacity:0"></div>`
  let coins = ''
  for (let i = 0; i < 14; i++) coins += ornamentEl(i % 4 === 3 ? 'sparkle4' : 'coin', { x: 1620, y: 505, size: 62 + (i % 3) * 14, clay: i % 4 !== 3, color: i % 4 === 3 ? '#FFFFFF' : '#F2C46D', seed: i + 3, cls: 'pcoin', style: `--i:${i}` })
  return inv + pay + badge + coins
}

export default {
  id: 'D-how',
  width: W,
  height: H,
  duration: 34,
  stillT: 2.8,
  build({ theme }) {
    const p = getTheme('light')
    const panels = [panel1, panel2, panel3, panel4]
    let scenes = ''
    for (let i = 0; i < 4; i++) {
      scenes += `<div class="abs sc sc${i}" style="inset:0;background:${bgs[i]};overflow:hidden"><div class="abs" style="left:-420px;top:-380px;width:1200px;height:1200px;background:radial-gradient(circle,rgba(255,95,162,0.3),transparent 62%)"></div>${glitterField({ theme: 'light', width: W, height: H, n: 28, seed: 40 + i })}${left(i, p)}${panels[i](p)}</div>`
    }
    const wm = wordmark({ layout: 'single', theme: 'light', write: true, underline: true, pad: 0.04 })
    const tw = 1080
    const th = Math.round((tw * wm.height) / wm.width)
    const svg = wm.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${tw}" height="${th}"`)
    const end = `<div class="abs sc ec" style="inset:0;background:${bgs[0]};overflow:hidden"><div class="abs" style="left:-420px;top:-380px;width:1200px;height:1200px;background:radial-gradient(circle,rgba(255,95,162,0.3),transparent 62%)"></div>${glitterField({ theme: 'light', width: W, height: H, n: 40, seed: 77, avoid: { x: 420, y: 200, w: 1080, h: 700 } })}${abs(logoMark({ variant: 'colour', size: 280, write: false }), { x: 820, y: 170, w: 280, h: 280, cls: 'emark' })}${abs(svg, { x: (W - tw) / 2, y: 470, cls: 'ewm' })}${text('Creators × brands, beautifully.', { font: 'display', size: 50, italic: true, weight: 500, color: p.ink, x: 0, y: 760, w: W, align: 'center', cls: 'etag' })}${ornamentEl('heart', { x: 400, y: 330, size: 130, clay: true, color: '#FF4D9D', cls: 'eo', seed: 3 })}${ornamentEl('bow', { x: 1530, y: 300, size: 150, clay: true, color: '#FF8DC2', cls: 'eo', seed: 4 })}${ornamentEl('sparkle4', { x: 1500, y: 800, size: 100, color: '#B79CFF', cls: 'eo' })}${ornamentEl('pearl', { x: 380, y: 800, size: 90, clay: true, color: '#FFFFFF', cls: 'eo', seed: 6 })}${ornamentEl('coin', { x: 300, y: 560, size: 100, clay: true, color: '#F2C46D', cls: 'eo', seed: 8 })}${ornamentEl('sparkle4', { x: 1640, y: 560, size: 80, color: logo.star, cls: 'eo' })}</div>`
    const bug = abs(logoMark({ variant: 'colour', size: 72 }), { x: 56, y: 40, w: 72, h: 72, cls: 'bug' })
    const bands = [0, 1, 2].map(i => `<div class="abs band band${i}" style="left:0;top:0;width:360px;height:${H}px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,0.75),rgba(255,255,255,0));opacity:0"></div>`).join('')
    return doc({ width: W, height: H, theme: 'light', body: `<script>${runtimeHelpers}</script>` + scenes + end + bands + bug, css: '.mk-disc,.mk-star{transform-box:fill-box;transform-origin:center}.ac{font-style:italic;color:#FF4D9D;font-weight:600}.abs{will-change:auto}' })
  },
  timeline(VP, tl) {
    const q = s => document.querySelector(s)
    const qa = s => Array.from(document.querySelectorAll(s))
    const S = [0, 7.8, 15.6, 23.4]
    const E = 31.2
    VP.fade(tl, q('.bug'), { at: 0.3, dur: 0.5 })
    VP.fade(tl, q('.bug'), { at: E + 0.2, dur: 0.4, from: 1, to: 0 })
    qa('.glit').forEach((g, i) => VP.twinkle(tl, g, { at: 0, period: 1.2 + (i % 5) * 0.4, phase: (i * 0.173) % 1, min: 0.25 }))
    qa('.sc').forEach(el => {
      el.style.zIndex = '1'
    })
    S.forEach((s, i) => {
      const sc = q('.sc' + i)
      if (i === 1) {
        D.wipe(tl, sc, { at: s, dur: 0.8, dir: 'left' })
        D.band(tl, q('.band0'), { at: s, dur: 0.8 })
      }
      if (i === 2) D.wipe(tl, sc, { at: s, dur: 0.9, dir: 'circle' })
      if (i === 3) {
        D.wipe(tl, sc, { at: s, dur: 0.8, dir: 'left' })
        D.band(tl, q('.band1'), { at: s, dur: 0.8 })
      }
      const o = i === 0 ? 0 : 0.4
      VP.popIn(tl, q('.bdg' + i), { at: s + o + 0.3, dur: 0.6, easing: VP.css.backBig, rot: -40 })
      VP.slide(tl, q('.stp' + i), { at: s + o + 0.5, dur: 0.5, from: 'left', dist: 30 })
      qa('.w' + i).forEach((w, k) => tl.add(w, [{ translate: '0 46px', opacity: 0 }, { opacity: 1, offset: 0.35 }, { translate: '0 0', opacity: 1 }], { at: s + o + 0.6 + k * 0.14, dur: 0.6, easing: VP.css.back }))
      VP.slide(tl, q('.sub' + i), { at: s + o + 1.4, dur: 0.6, from: 'up', dist: 20 })
      qa('.dot' + i).forEach((d, k) => VP.fade(tl, d, { at: s + o + 0.3 + k * 0.05, dur: 0.3 }))
      VP.floatLoop(tl, q('.bdg' + i), { at: s + o + 1, amp: 5, period: 3.9 })
    })
    q('.band0').style.zIndex = '3'
    q('.band1').style.zIndex = '3'
    const a = S[0]
    VP.popIn(tl, q('.card1'), { at: a + 0.9, dur: 0.8, from: 0.85 })
    VP.fade(tl, q('.bavatar'), { at: a + 1.6, dur: 0.4 })
    VP.fade(tl, q('.bname'), { at: a + 1.7, dur: 0.4 })
    D.typed(tl, q('.typ'), 'Summer glow launch', { at: a + 2.0, dur: 1.6 })
    VP.slide(tl, q('.desc'), { at: a + 3.6, dur: 0.5, from: 'up', dist: 14 })
    ;['.c1', '.c2', '.c3', '.c4'].forEach((c, k) => VP.popIn(tl, q(c), { at: a + 4.0 + k * 0.32, dur: 0.5, easing: VP.css.backBig }))
    VP.fade(tl, q('.budl'), { at: a + 5.3, dur: 0.4 })
    VP.counter(tl, q('.bud'), { from: 0, to: 45000, at: a + 5.4, dur: 1.1, prefix: '₹' })
    VP.popIn(tl, q('.cta'), { at: a + 5.9, dur: 0.6, easing: VP.css.backBig })
    D.press(tl, q('.cta'), { at: a + 6.9, dur: 0.4 })
    qa('.fl').forEach((el, k) => {
      VP.popIn(tl, el, { at: a + 1.3 + k * 0.2, dur: 0.6 })
      VP.floatLoop(tl, el, { at: a + 2, amp: 12, period: 3.9, phase: k * 0.25, tilt: 4 })
    })
    const b = S[1]
    const fly = [['-900px -200px', '-18deg'], ['0px -700px', '8deg'], ['900px -200px', '18deg']]
    qa('.cc').forEach((c, k) => tl.add(c, [{ translate: fly[k][0], rotate: fly[k][1], opacity: 0, scale: 0.8 }, { opacity: 1, offset: 0.3 }, { translate: '0 0', rotate: '0deg', opacity: 1, scale: 1 }], { at: b + 1.6 + k * 0.4, dur: 0.9, easing: VP.css.back }))
    VP.popIn(tl, q('.selring'), { at: b + 3.4, dur: 0.5, from: 1.15, easing: VP.css.back })
    VP.popIn(tl, q('.credit'), { at: b + 3.0, dur: 0.6, easing: VP.css.backBig })
    VP.popIn(tl, q('.apply'), { at: b + 3.6, dur: 0.6, easing: VP.css.backBig })
    D.press(tl, q('.apply'), { at: b + 5.0, dur: 0.4 })
    D.ring(tl, q('.rip'), { at: b + 5.0, dur: 0.8, from: 0.9, to: 1.6 })
    D.swap(tl, q('.al'), { at: b + 5.2, from: 'Apply to campaign', to: 'Applied' })
    tl.tick(t => {
      q('.cn').textContent = t >= b + 5.2 ? '11' : '12'
    })
    D.pulse(tl, q('.credit'), { at: b + 5.2, s: 1.1, dur: 0.5 })
    VP.slide(tl, q('.note'), { at: b + 5.8, dur: 0.6, from: 'up', dist: 40 })
    const c = S[2]
    VP.popIn(tl, q('.apprc'), { at: c + 1.6, dur: 0.7, from: 0.88 })
    qa('.arow').forEach((r, k) => {
      const t0 = c + 2.6 + k * 0.7
      tl.add(r.querySelector('.ck'), [{ scale: 0, opacity: 0 }, { opacity: 1, offset: 0.2 }, { scale: 1, opacity: 1 }], { at: t0, dur: 0.5, easing: VP.css.backBig })
      VP.slide(tl, r.querySelector('.apv'), { at: t0 + 0.2, dur: 0.4, from: 'left', dist: 20 })
    })
    VP.popIn(tl, q('.chartc'), { at: c + 4.5, dur: 0.7, from: 0.9 })
    VP.strokeDraw(tl, q('.chline'), { at: c + 5.2, dur: 1.6, fillAfter: false, tail: 0.1 })
    VP.fade(tl, q('.charea'), { at: c + 5.8, dur: 1.2 })
    VP.popIn(tl, q('.chdot'), { at: c + 6.7, dur: 0.4, easing: VP.css.backBig })
    VP.popIn(tl, q('.post0'), { at: c + 5.6, dur: 0.6, from: 0.85 })
    VP.popIn(tl, q('.post1'), { at: c + 5.9, dur: 0.6, from: 0.85 })
    VP.counter(tl, q('.vw0'), { from: 0, to: 128400, at: c + 6.0, dur: 1.6 })
    VP.counter(tl, q('.lk0'), { from: 0, to: 9420, at: c + 6.0, dur: 1.6 })
    VP.counter(tl, q('.vw1'), { from: 0, to: 86250, at: c + 6.2, dur: 1.4 })
    VP.counter(tl, q('.lk1'), { from: 0, to: 6310, at: c + 6.2, dur: 1.4 })
    const d = S[3]
    VP.slide(tl, q('.invc'), { at: d + 1.6, dur: 0.7, from: 'left', dist: 80 })
    VP.popIn(tl, q('.gstc'), { at: d + 2.4, dur: 0.5, easing: VP.css.backBig })
    VP.popIn(tl, q('.duec'), { at: d + 2.7, dur: 0.5, easing: VP.css.backBig })
    VP.popIn(tl, q('.payc'), { at: d + 3.3, dur: 0.7, from: 0.88 })
    VP.counter(tl, q('.amt'), { from: 0, to: 48000, at: d + 3.9, dur: 1.2, prefix: '₹' })
    VP.popIn(tl, q('.pbadge'), { at: d + 4.5, dur: 0.6, easing: VP.css.backBig, rot: -60 })
    D.ring(tl, q('.prip'), { at: d + 4.6, dur: 0.9, from: 1, to: 2.4 })
    qa('.pcoin').forEach((el, k) => {
      const ang = (k / 14) * Math.PI * 2 + 0.2
      const sp = 380 + (k % 4) * 110
      D.arc(tl, el, { at: d + 4.6 + (k % 3) * 0.03, dur: 1.8, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 260, g: 900, spin: (k % 2 ? 1 : -1) * 420 })
    })
    VP.confettiBurst(tl, q('.sc3'), { n: 46, seed: 9, at: d + 4.6, dur: 2.0, x: 1620, y: 505, angle: [-Math.PI * 1.0, Math.PI * 0.0], speed: [300, 900], gravity: 1100, size: [10, 20] })
    VP.popIn(tl, q('.pc1'), { at: d + 5.4, dur: 0.5, easing: VP.css.backBig })
    VP.popIn(tl, q('.pc2'), { at: d + 5.8, dur: 0.5, easing: VP.css.backBig })
    VP.popIn(tl, q('.pc3'), { at: d + 6.3, dur: 0.5, easing: VP.css.backBig })
    VP.fade(tl, q('.settle'), { at: d + 6.5, dur: 0.5 })
    const ec = q('.ec')
    D.wipe(tl, ec, { at: E, dur: 0.9, dir: 'circle' })
    VP.popIn(tl, q('.emark'), { at: E + 0.7, dur: 0.6, easing: VP.css.backBig })
    VP.writeOn(tl, q('.ewm'), { at: E + 1.1, dur: 1.2, tail: 0.3 })
    VP.strokeDraw(tl, q('.ewm').querySelector('.swoosh'), { at: E + 2.2, dur: 0.4, fillAfter: false, tail: 0.1 })
    VP.slide(tl, q('.etag'), { at: E + 2.2, dur: 0.5, from: 'up', dist: 14 })
    qa('.eo').forEach((el, k) => {
      VP.popIn(tl, el, { at: E + 0.9 + k * 0.1, dur: 0.6 })
      VP.floatLoop(tl, el, { at: E + 1.6, amp: 8, period: 2.8, phase: k * 0.2 })
    })
  }
}
