export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const rng = mulberry32

export const ease = {
  linear: t => t,
  inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  outBack: t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  outElastic: t => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)
}

export const css = {
  linear: 'linear',
  out: 'cubic-bezier(.22,1,.36,1)',
  in: 'cubic-bezier(.64,0,.78,0)',
  inOut: 'cubic-bezier(.65,0,.35,1)',
  soft: 'cubic-bezier(.4,0,.2,1)',
  back: 'cubic-bezier(.34,1.56,.64,1)',
  backBig: 'cubic-bezier(.3,2.1,.5,1)',
  burst: 'cubic-bezier(.12,.9,.25,1.12)'
}

export function wrap(t, period) {
  return ((t % period) + period) % period
}

export function pingPong(t, period) {
  const x = wrap(t, period * 2)
  return x <= period ? x : period * 2 - x
}

export function lerp(a, b, t) {
  return a + (b - a) * t
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v))
}

export class Timeline {
  constructor(duration, { loop = false } = {}) {
    this.duration = duration
    this.loop = loop
    this.anims = []
    this.tickers = []
  }

  add(el, keyframes, { at = 0, dur = 0.5, easing = 'linear', iterations = 1, iterationStart = 0, fill = 'both', direction = 'normal', composite = 'replace' } = {}) {
    const a = el.animate(keyframes, { delay: at * 1000, duration: Math.max(1, dur * 1000), easing, iterations, iterationStart, fill, direction, composite })
    a.pause()
    this.anims.push(a)
    return a
  }

  tick(fn) {
    this.tickers.push(fn)
  }

  seek(t) {
    const tt = this.loop ? wrap(t, this.duration) : t
    const ms = tt * 1000
    for (const a of this.anims) a.currentTime = ms
    for (const fn of this.tickers) fn(tt)
  }

  checkPeriod(period) {
    if (this.loop) {
      const k = this.duration / period
      if (Math.abs(k - Math.round(k)) > 1e-6) console.warn(`period ${period} does not divide loop duration ${this.duration}`)
    }
  }

  sequence(items, { overlap = 0.5, start = 0, transition = 'fade' } = {}) {
    let t = start
    const out = []
    items.forEach((it, i) => {
      const first = i === 0
      const last = i === items.length - 1
      const tr = it.transition || transition
      const inDur = first ? 0.001 : overlap
      const outDur = last ? 0.001 : overlap
      const at = t
      const end = t + it.dur
      this.add(it.el, [{ opacity: 0 }, { opacity: 1 }], { at, dur: inDur })
      this.add(it.el, [{ opacity: 1 }, { opacity: 0 }], { at: end - outDur + (last ? 0 : 0), dur: outDur })
      if (tr === 'slide' && !first) this.add(it.el, [{ translate: '8% 0' }, { translate: '0 0' }], { at, dur: inDur, easing: css.out })
      if (tr === 'wipe' && !first) this.add(it.el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { at, dur: inDur, easing: css.inOut })
      if (tr === 'zoom' && !first) this.add(it.el, [{ scale: 1.08 }, { scale: 1 }], { at, dur: inDur + 0.3, easing: css.out })
      out.push({ el: it.el, at, end })
      t = end - (last ? 0 : overlap)
    })
    return out
  }
}

export function centreOf(el) {
  let x = el.offsetWidth / 2
  let y = el.offsetHeight / 2
  let n = el
  while (n) {
    x += n.offsetLeft
    y += n.offsetTop
    n = n.offsetParent
  }
  return { x, y }
}

export function popIn(tl, el, { at = 0, dur = 0.6, from = 0, rot = 0, easing = css.back } = {}) {
  return tl.add(el, [{ scale: from, opacity: 0, rotate: `${rot}deg` }, { opacity: 1, offset: 0.25 }, { scale: 1, opacity: 1, rotate: '0deg' }], { at, dur, easing })
}

export function fade(tl, el, { at = 0, dur = 0.5, from = 0, to = 1, easing = css.soft } = {}) {
  return tl.add(el, [{ opacity: from }, { opacity: to }], { at, dur, easing })
}

export function slide(tl, el, { at = 0, dur = 0.6, from = 'up', dist = 60, out = false, easing = css.out } = {}) {
  const v = { up: [0, dist], down: [0, -dist], left: [dist, 0], right: [-dist, 0] }[from]
  const a = `${v[0]}px ${v[1]}px`
  const kf = out ? [{ translate: '0 0', opacity: 1 }, { translate: a, opacity: 0 }] : [{ translate: a, opacity: 0 }, { translate: '0 0', opacity: 1 }]
  return tl.add(el, kf, { at, dur, easing })
}

export function reveal(tl, el, { at = 0, dur = 0.7, dir = 'left', out = false, easing = css.inOut } = {}) {
  const closed = { left: 'inset(0 100% 0 0)', right: 'inset(0 0 0 100%)', up: 'inset(100% 0 0 0)', down: 'inset(0 0 100% 0)', circle: 'circle(0% at 50% 50%)' }[dir]
  const open = dir === 'circle' ? 'circle(75% at 50% 50%)' : 'inset(0 0 0 0)'
  return tl.add(el, out ? [{ clipPath: open }, { clipPath: closed }] : [{ clipPath: closed }, { clipPath: open }], { at, dur, easing })
}

export function burstFromCentre(tl, el, { at = 0, dur = 0.9, origin, rot = 0, idle = true, amp = 8, period = 3, phase = 0, twinkle: tw = 0, easing = css.burst } = {}) {
  const c = centreOf(el)
  const o = origin || { x: 0, y: 0 }
  const dx = o.x - c.x
  const dy = o.y - c.y
  const anim = tl.add(
    el,
    [
      { translate: `${dx}px ${dy}px`, scale: 0.1, opacity: 0, rotate: `${-rot}deg` },
      { opacity: 1, offset: 0.2 },
      { translate: '0px 0px', scale: 1, opacity: 1, rotate: '0deg' }
    ],
    { at, dur, easing }
  )
  if (idle) {
    floatLoop(tl, el, { at: at + dur, amp, period, phase })
    if (tw) twinkle(tl, el, { at: at + dur, period: tw, phase })
  }
  return anim
}

export function floatLoop(tl, el, { at = 0, amp = 10, ampX = null, period = 3, phase = 0, tilt = 0 } = {}) {
  tl.checkPeriod(period)
  const ax = ampX === null ? amp * 0.35 : ampX
  const n = 12
  const kf = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    kf.push({ translate: `${(Math.sin(a) * ax).toFixed(2)}px ${(-Math.sin(a + 0.6) * amp).toFixed(2)}px`, rotate: `${(Math.sin(a) * tilt).toFixed(2)}deg` })
  }
  return tl.add(el, kf, { at, dur: period, iterations: Infinity, iterationStart: wrap(phase, 1), composite: 'add', fill: 'forwards' })
}

export function orbit(tl, el, { at = 0, rx = 20, ry = 20, period = 4, phase = 0 } = {}) {
  tl.checkPeriod(period)
  const n = 16
  const kf = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    kf.push({ translate: `${(Math.sin(a) * rx).toFixed(2)}px ${(Math.cos(a) * ry - ry).toFixed(2)}px` })
  }
  return tl.add(el, kf, { at, dur: period, iterations: Infinity, iterationStart: wrap(phase, 1), composite: 'add', fill: 'forwards' })
}

export function twinkle(tl, el, { at = 0, period = 2, phase = 0, min = 0.35, scaleMin = 0.75, inner = true } = {}) {
  tl.checkPeriod(period)
  const t = inner && el.firstElementChild ? el.firstElementChild : el
  return tl.add(t, [{ opacity: 1, scale: 1 }, { opacity: min, scale: scaleMin }, { opacity: 1, scale: 1 }], { at, dur: period, iterations: Infinity, iterationStart: wrap(phase, 1), easing: css.inOut, fill: 'forwards' })
}

export function parallax(tl, els, { depths, rx = 24, ry = 16, period = 6, at = 0 } = {}) {
  els.forEach((el, i) => {
    const d = depths ? depths[i] : (i + 1) / els.length
    orbit(tl, el, { at, rx: rx * d, ry: ry * d, period, phase: (i * 0.137) % 1 })
  })
}

export function kenBurns(tl, el, { at = 0, dur = 5, from = { s: 1, x: 0, y: 0 }, to = { s: 1.12, x: -20, y: -10 }, easing = css.soft } = {}) {
  return tl.add(el, [{ scale: from.s, translate: `${from.x}px ${from.y}px` }, { scale: to.s, translate: `${to.x}px ${to.y}px` }], { at, dur, easing })
}

export function strokeDraw(tl, path, { at = 0, dur = 0.8, easing = css.inOut, fillAfter = true, tail = 0.4 } = {}) {
  const k = dur / (dur + tail)
  const a = tl.add(path, [{ offset: 0, strokeDashoffset: 1, strokeOpacity: 0 }, { offset: 0.01, strokeDashoffset: 0.99, strokeOpacity: 1 }, { offset: k, strokeDashoffset: 0, strokeOpacity: 1 }, { offset: 1, strokeDashoffset: 0, strokeOpacity: fillAfter ? 0 : 1 }], { at, dur: dur + tail, easing: 'linear' })
  if (fillAfter) tl.add(path, [{ fillOpacity: 0 }, { fillOpacity: 1 }], { at: at + dur * 0.75, dur: tail + dur * 0.25, easing: css.soft })
  return a
}

export function writeOn(tl, root, { at = 0, dur = 3, tail = 0.45, pen = true, selector = 'path.g', overlap = 0.12, ease: easeFn = null } = {}) {
  const gs = Array.from(root.querySelectorAll(selector))
  const total = gs.reduce((s, g) => s + Number(g.dataset.w || 300), 0)
  const slots = []
  let cum = 0
  for (const g of gs) {
    const w = Number(g.dataset.w || 300)
    const s = at + (dur * cum) / total
    const d = (dur * w) / total + dur * overlap * (w / total)
    slots.push({ g, s, d })
    cum += w
    const k = d / (d + tail)
    tl.add(g, [{ offset: 0, strokeDashoffset: 1, strokeOpacity: 0 }, { offset: 0.01, strokeDashoffset: 0.99, strokeOpacity: 1 }, { offset: k, strokeDashoffset: 0, strokeOpacity: 1 }, { offset: 1, strokeDashoffset: 0, strokeOpacity: 0 }], { at: s, dur: d + tail, easing: 'linear' })
    tl.add(g, [{ fillOpacity: 0 }, { fillOpacity: 1 }], { at: s + d * 0.7, dur: tail, easing: css.soft })
  }
  const penEl = pen ? root.querySelector('.pen') : null
  if (penEl) {
    const lens = slots.map(x => x.g.getTotalLength())
    const end = at + dur + dur * overlap
    tl.tick(t => {
      let hit = null
      for (let i = slots.length - 1; i >= 0; i--) {
        const x = slots[i]
        if (t >= x.s && t <= x.s + x.d) {
          hit = { x, i }
          break
        }
      }
      if (!hit || t > end) {
        penEl.setAttribute('opacity', '0')
        return
      }
      const p = clamp((t - hit.x.s) / hit.x.d, 0, 1)
      const pt = hit.x.g.getPointAtLength(p * lens[hit.i])
      const m = penEl.parentNode.getCTM().inverse().multiply(hit.x.g.getCTM())
      const q = new DOMPoint(pt.x, pt.y).matrixTransform(m)
      penEl.setAttribute('cx', q.x.toFixed(1))
      penEl.setAttribute('cy', q.y.toFixed(1))
      penEl.setAttribute('opacity', '0.95')
    })
  }
  return { start: at, end: at + dur + dur * overlap + tail, slots }
}

export function lightSweep(tl, host, { at = 0, dur = 1.2, angle = 20, widthFrac = 0.4, color = 'rgba(255,255,255,0.75)', period = 0 } = {}) {
  const w = host.offsetWidth
  const bar = document.createElement('div')
  bar.style.cssText = `position:absolute;top:-20%;bottom:-20%;left:0;width:${w * widthFrac}px;pointer-events:none;background:linear-gradient(90deg,transparent,${color},transparent);transform:skewX(${-angle}deg);mix-blend-mode:soft-light`
  host.style.position = host.style.position || 'relative'
  host.style.overflow = 'hidden'
  host.appendChild(bar)
  const kf = [{ translate: `${-w * widthFrac}px 0` }, { translate: `${w}px 0` }]
  if (period) {
    tl.checkPeriod(period)
    return tl.add(bar, kf, { at, dur: period, iterations: Infinity, easing: css.inOut })
  }
  return tl.add(bar, kf, { at, dur, easing: css.inOut })
}

export function kineticText(tl, el, { mode = 'word', at = 0, stagger = 0.08, dur = 0.55, from = 'up', dist = 40, easing = css.back } = {}) {
  const text = el.textContent
  el.textContent = ''
  const parts = mode === 'letter' ? Array.from(text) : text.split(/(\s+)/)
  const spans = []
  for (const p of parts) {
    if (/^\s+$/.test(p)) {
      el.appendChild(document.createTextNode(p))
      continue
    }
    const s = document.createElement('span')
    s.textContent = p
    s.style.display = 'inline-block'
    s.style.whiteSpace = 'pre'
    el.appendChild(s)
    spans.push(s)
  }
  spans.forEach((s, i) => {
    const kf = from === 'scale' ? [{ scale: 0, opacity: 0 }, { opacity: 1, offset: 0.3 }, { scale: 1, opacity: 1 }] : [{ translate: `0 ${dist}px`, scale: 0.7, opacity: 0 }, { opacity: 1, offset: 0.3 }, { translate: '0 0', scale: 1, opacity: 1 }]
    tl.add(s, kf, { at: at + i * stagger, dur, easing })
  })
  return spans
}

export function counter(tl, el, { from = 0, to = 100, at = 0, dur = 1.2, decimals = 0, prefix = '', suffix = '', thousands = true, easing = 'out' } = {}) {
  const fn = ease[easing] || ease.out
  const fmt = v => {
    const s = v.toFixed(decimals)
    const [i, d] = s.split('.')
    const ii = thousands ? i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : i
    return prefix + ii + (d ? '.' + d : '') + suffix
  }
  el.textContent = fmt(from)
  tl.tick(t => {
    const p = clamp((t - at) / dur, 0, 1)
    el.textContent = fmt(lerp(from, to, fn(p)))
  })
}

export function confettiBurst(tl, host, { n = 60, seed = 1, at = 0, dur = 2.2, x = 0, y = 0, angle = [-Math.PI * 0.95, -Math.PI * 0.05], speed = [500, 1300], gravity = 1500, colors = ['#FF4D9D', '#FF8DC2', '#B79CFF', '#F2C46D', '#FFFFFF'], size = [10, 22], steps = 16, drag = 0.8 } = {}) {
  const r = rng(seed)
  const out = []
  for (let i = 0; i < n; i++) {
    const a = lerp(angle[0], angle[1], r())
    const v = lerp(speed[0], speed[1], r())
    const s = lerp(size[0], size[1], r())
    const kind = Math.floor(r() * 3)
    const col = colors[Math.floor(r() * colors.length)]
    const spin = (r() - 0.5) * 1440
    const el = document.createElement('div')
    el.style.cssText = `position:absolute;left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${kind === 0 ? s * 0.5 : s}px;background:${col};border-radius:${kind === 1 ? '50%' : kind === 2 ? '3px' : '2px'};opacity:0;pointer-events:none`
    host.appendChild(el)
    const kf = []
    for (let k = 0; k <= steps; k++) {
      const p = k / steps
      const tt = p * dur
      const damp = (1 - Math.exp(-drag * tt * 3)) / (drag * 3)
      const px = Math.cos(a) * v * damp
      const py = Math.sin(a) * v * damp + 0.5 * gravity * tt * tt
      kf.push({ translate: `${px.toFixed(1)}px ${py.toFixed(1)}px`, rotate: `${(spin * p).toFixed(0)}deg`, opacity: p < 0.04 ? p / 0.04 : p > 0.75 ? Math.max(0, 1 - (p - 0.75) / 0.25) : 1, offset: p })
    }
    tl.add(el, kf, { at: at + r() * 0.08, dur, easing: 'linear' })
    out.push(el)
  }
  return out
}

export function cardFlip(tl, el, { at = 0, dur = 0.8, axis = 'y', to = 180, easing = css.inOut } = {}) {
  el.style.backfaceVisibility = 'hidden'
  return tl.add(el, [{ rotate: `${axis} 0deg` }, { rotate: `${axis} ${to}deg` }], { at, dur, easing })
}

export function cardStack(tl, els, { at = 0, stagger = 0.18, dur = 0.7, dist = 400, spread = 14, easing = css.back } = {}) {
  els.forEach((el, i) => {
    const rot = (i - (els.length - 1) / 2) * spread * 0.4
    tl.add(el, [{ translate: `0 ${dist}px`, rotate: `${rot * 3}deg`, opacity: 0, scale: 0.9 }, { opacity: 1, offset: 0.3 }, { translate: `0 0`, rotate: `${rot}deg`, opacity: 1, scale: 1 }], { at: at + i * stagger, dur, easing })
  })
}

export function fit(el, maxW, minSize = 8) {
  let s = parseFloat(getComputedStyle(el).fontSize)
  el.style.whiteSpace = 'nowrap'
  while (el.scrollWidth > maxW && s > minSize) {
    s -= 1
    el.style.fontSize = s + 'px'
  }
}
