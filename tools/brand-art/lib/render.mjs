import { createRequire } from 'node:module'
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync, statSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join, extname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpus } from 'node:os'
import { doc } from './layout.mjs'
import { fontLoadList } from './fonts.mjs'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const require = createRequire(join(ROOT, 'backend', 'package.json'))
const { chromium } = require('playwright-core')

export const FFMPEG = process.env.FFMPEG || '/Volumes/KRYPTIX/opt/homebrew/bin/ffmpeg'
export const FFPROBE = process.env.FFPROBE || '/Volumes/KRYPTIX/opt/homebrew/bin/ffprobe'
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

let browserPromise = null

export function getBrowser() {
  if (!browserPromise) browserPromise = chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu-vsync', '--force-color-profile=srgb', '--hide-scrollbars', '--font-render-hinting=none'] })
  return browserPromise
}

export async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise
    browserPromise = null
    await b.close()
  }
}

let runtimeCache = null

export function runtimeSource() {
  if (runtimeCache) return runtimeCache
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'motion.mjs'), 'utf8')
  const names = [...src.matchAll(/^export (?:function|const|class) (\w+)/gm)].map(m => m[1])
  runtimeCache = `window.VP=(function(){${src.replace(/^export /gm, '')}\nreturn {${names.join(',')}}})();`
  return runtimeCache
}

function timelineExpr(fn) {
  if (!fn) return 'null'
  const s = fn.toString()
  if (/^(async\s+)?timeline\s*\(/.test(s)) return `({${s}}).timeline`
  return `(${s})`
}

export async function resolveScene(scene) {
  if (typeof scene === 'string') {
    const p = scene.includes('/') ? scene : join(dirname(fileURLToPath(import.meta.url)), '..', 'scenes', `${scene}.mjs`)
    const mod = await import(p.startsWith('/') ? p : join(process.cwd(), p))
    return mod.default || mod.scene || mod
  }
  return scene
}

export async function prepare({ scene = null, html = null, theme = 'light', width = null, height = null, duration = null, loop = false, params = {}, transparent = false }) {
  let sc = scene ? await resolveScene(scene) : null
  const w = width || (sc && sc.width) || 1080
  const h = height || (sc && sc.height) || 1080
  const d = duration || (sc && sc.duration) || 4
  const lp = loop || !!(sc && sc.loop)
  let body = html
  if (sc) body = await sc.build({ theme, width: w, height: h, duration: d, loop: lp, ...params })
  if (!/<html/i.test(body)) body = doc({ width: w, height: h, theme, body, transparent })
  const ctx = JSON.stringify({ width: w, height: h, duration: d, theme, loop: lp, ...params })
  const tl = timelineExpr(sc && sc.timeline)
  const init = `<script>${runtimeSource()}</script><script>window.__init=async function(){const ctx=${ctx};try{await Promise.all(${JSON.stringify(fontLoadList)}.map(f=>document.fonts.load(f)))}catch(e){}await document.fonts.ready;document.querySelectorAll('[data-fit]').forEach(e=>VP.fit(e,Number(e.dataset.fit)));const tl=new VP.Timeline(ctx.duration,{loop:ctx.loop});window.__tl=tl;const fn=${tl};if(fn)fn(VP,tl,ctx);window.__seek=function(t){tl.seek(t)};tl.seek(0);return true}</script>`
  body = body.includes('</body>') ? body.replace('</body>', `${init}</body>`) : body + init
  return { html: body, width: w, height: h, duration: d, loop: lp, scene: sc }
}

async function openPage(browser, prep, scale, transparent) {
  const ctx = await browser.newContext({ viewport: { width: prep.width, height: prep.height }, deviceScaleFactor: scale })
  const page = await ctx.newPage()
  await page.setContent(prep.html, { waitUntil: 'load' })
  await page.evaluate(() => window.__init())
  return { page, ctx }
}

function ensureDir(file) {
  mkdirSync(dirname(file), { recursive: true })
}

export async function renderStill({ scene = null, html = null, theme = 'light', width = null, height = null, scale = 1, transparent = false, out, t = null, quality = 92, loop = false, params = {}, duration = null } = {}) {
  const t0 = Date.now()
  const prep = await prepare({ scene, html, theme, width, height, loop, params, transparent, duration })
  const browser = await getBrowser()
  const { page, ctx } = await openPage(browser, prep, scale, transparent)
  const tt = t === null ? (prep.scene && prep.scene.stillT !== undefined ? prep.scene.stillT : prep.duration) : t
  await page.evaluate(x => window.__seek(x), Math.min(tt, prep.loop ? prep.duration - 1e-3 : tt))
  const ext = extname(out).toLowerCase()
  const png = ext === '.jpg' || ext === '.jpeg' ? null : await page.screenshot({ type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width: prep.width, height: prep.height } })
  ensureDir(out)
  if (ext === '.png') writeFileSync(out, png)
  else if (ext === '.jpg' || ext === '.jpeg') writeFileSync(out, await page.screenshot({ type: 'jpeg', quality, clip: { x: 0, y: 0, width: prep.width, height: prep.height } }))
  else {
    const r = spawnSync(FFMPEG, ['-y', '-v', 'error', '-f', 'image2pipe', '-i', '-', '-quality', String(quality), out], { input: png })
    if (r.status !== 0) throw new Error(String(r.stderr))
  }
  await ctx.close()
  return { out, ms: Date.now() - t0, width: prep.width * scale, height: prep.height * scale }
}

export async function renderSvg(svg, { width = 3000, out, transparent = true, bg = null, scale = 1 } = {}) {
  const m = svg.match(/viewBox="([-\d.\s]+)"/)
  const vb = m[1].trim().split(/\s+/).map(Number)
  const height = Math.round((width * vb[3]) / vb[2])
  const inline = svg.replace(/<svg ([^>]*?)width="[^"]*" height="[^"]*"/, '<svg $1width="100%" height="100%"')
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:${bg || 'transparent'}}svg{display:block;width:${width}px;height:${height}px}</style></head><body>${inline}</body></html>`
  const browser = await getBrowser()
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
  const page = await ctx.newPage()
  await page.setContent(html, { waitUntil: 'load' })
  ensureDir(out)
  await page.screenshot({ path: out, type: 'png', omitBackground: transparent && !bg, clip: { x: 0, y: 0, width, height } })
  await ctx.close()
  return { out, width: width * scale, height: height * scale }
}

export function probe(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames,duration:stream_tags=alpha_mode:format=duration,size', '-of', 'json', file], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr)
  const j = JSON.parse(r.stdout)
  const s = j.streams[0]
  const [a, b] = s.r_frame_rate.split('/').map(Number)
  return { codec: s.codec_name, pix_fmt: s.pix_fmt, width: s.width, height: s.height, fps: a / b, frames: Number(s.nb_read_frames), duration: Number(j.format.duration), bytes: Number(j.format.size), alpha: s.tags && s.tags.alpha_mode === '1' }
}

function buildEncoders({ formats, alpha, width, height, fps, crf, bg, base, maxMB, duration, codecOverrides }) {
  const k = formats.length
  const lines = []
  const maps = []
  const split = k > 1 ? `[0:v]split=${k}${formats.map((_, i) => `[s${i}]`).join('')}` : null
  if (split) lines.push(split)
  const bgc = bg || '#FFB3D1'
  const kbps = maxMB ? Math.floor((maxMB * 8 * 1024) / duration) : null
  formats.forEach((fmt, i) => {
    const src = k > 1 ? `[s${i}]` : '[0:v]'
    const out = `[o${i}]`
    const file = `${base}.${fmt}`
    if (fmt === 'mp4') {
      if (alpha) lines.push(`color=c=${bgc}:s=${width}x${height}:r=${fps}[b${i}]`, `[b${i}]${src}overlay=shortest=1:format=auto,format=yuv420p${out}`)
      else lines.push(`${src}scale=in_range=pc:out_range=tv,format=yuv420p${out}`)
      const rate = kbps ? ['-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`] : ['-maxrate', '12M', '-bufsize', '24M']
      maps.push({ out, args: ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf.mp4), '-profile:v', 'high', ...rate, '-movflags', '+faststart', '-r', String(fps), '-an'], file })
    } else if (fmt === 'webm') {
      lines.push(`${src}format=${alpha ? 'yuva420p' : 'yuv420p'}${out}`)
      const rate = kbps ? ['-b:v', `${kbps}k`] : ['-b:v', '0']
      maps.push({ out, args: ['-c:v', 'libvpx-vp9', '-crf', String(crf.webm), ...rate, '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-auto-alt-ref', '0', '-r', String(fps), '-an'], file })
    } else throw new Error(`unsupported format ${fmt}`)
  })
  return { filter: lines.join(';'), maps }
}

export async function renderVideo({ scene = null, html = null, theme = 'light', width = null, height = null, fps = 30, duration = null, out, formats = ['mp4'], alpha = false, crf = {}, loop = false, scale = 1, workers = null, bg = '#FFB3D1', maxMB = null, params = {}, keepFrames = false, onProgress = null } = {}) {
  const t0 = Date.now()
  const prep = await prepare({ scene, html, theme, width, height, duration, loop, params, transparent: alpha })
  const W = prep.width * scale
  const H = prep.height * scale
  if (formats.includes('mp4') && (W % 2 || H % 2)) throw new Error('mp4 needs even dimensions')
  const total = Math.round(prep.duration * fps)
  const n = Math.max(1, Math.min(workers || Math.min(4, Math.max(1, cpus().length - 2)), total))
  const base = out.replace(/\.(mp4|webm)$/i, '')
  ensureDir(base + '.x')
  const enc = buildEncoders({ formats, alpha, width: W, height: H, fps, crf: { mp4: 23, webm: 32, ...crf }, bg, base, maxMB, duration: prep.duration })
  const useJpeg = !alpha
  const args = ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', useJpeg ? 'mjpeg' : 'png', '-i', '-', '-filter_complex', enc.filter]
  for (const m of enc.maps) args.push('-map', m.out, ...m.args, m.file)
  const ff = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'] })
  let err = ''
  ff.stderr.on('data', d => (err += d))
  const ffDone = new Promise(res => ff.on('close', res))
  ff.stdin.on('error', () => {})
  const browser = await getBrowser()
  const pages = await Promise.all(Array.from({ length: n }, () => openPage(browser, prep, scale, alpha)))
  const done = new Map()
  let nextIdx = 0
  let written = 0
  const clip = { x: 0, y: 0, width: prep.width, height: prep.height }
  const window_ = n * 3
  const runWorker = async ({ page }) => {
    while (true) {
      const i = nextIdx++
      if (i >= total) return
      while (i - written > window_) await new Promise(r => setTimeout(r, 2))
      await page.evaluate(t => window.__seek(t), i / fps)
      const buf = await page.screenshot(useJpeg ? { type: 'jpeg', quality: 96, clip } : { type: 'png', omitBackground: true, clip })
      done.set(i, buf)
    }
  }
  const writer = (async () => {
    while (written < total) {
      const b = done.get(written)
      if (!b) {
        await new Promise(r => setTimeout(r, 2))
        continue
      }
      done.delete(written)
      if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r))
      written++
      if (onProgress && written % 30 === 0) onProgress(written, total)
    }
    ff.stdin.end()
  })()
  await Promise.all([...pages.map(runWorker), writer])
  const code = await ffDone
  await Promise.all(pages.map(p => p.ctx.close()))
  if (code !== 0) throw new Error('ffmpeg failed: ' + err.slice(-800))
  return { files: enc.maps.map(m => m.file), frames: total, ms: Date.now() - t0, workers: n }
}

export async function checkLoop({ scene, theme = 'light', width = null, height = null, duration = null, params = {} }) {
  const prep = await prepare({ scene, theme, width, height, duration, loop: true, params })
  const browser = await getBrowser()
  const { page, ctx } = await openPage(browser, prep, 1, false)
  const clip = { x: 0, y: 0, width: prep.width, height: prep.height }
  await page.evaluate(() => window.__seek(0))
  const a = await page.screenshot({ type: 'png', clip })
  await page.evaluate(d => window.__seek(d), prep.duration)
  const b = await page.screenshot({ type: 'png', clip })
  await ctx.close()
  return a.equals(b)
}

export function contactSheet(video, { n = 12, cols = 4, out, bg = '#9aa0a6', thumbW = 360 } = {}) {
  const info = probe(video)
  const rows = Math.ceil(n / cols)
  const dec = video.endsWith('.webm') ? ['-c:v', 'libvpx-vp9'] : []
  const thumbH = Math.round((thumbW * info.height) / info.width / 2) * 2
  const fl = `color=c=${bg}:s=${info.width}x${info.height}:r=${info.fps}[b];[b][0:v]overlay=shortest=1:format=auto,fps=${n}/${info.duration},scale=${thumbW}:${thumbH},tile=${cols}x${rows}:padding=8:margin=8:color=#222222`
  ensureDir(out)
  const r = spawnSync(FFMPEG, ['-y', '-v', 'error', ...dec, '-i', video, '-filter_complex', fl, '-frames:v', '1', out], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr)
  return out
}

export function scratch(name) {
  const p = join(ROOT, '.local', 'brand-art', name)
  mkdirSync(dirname(p), { recursive: true })
  return p
}
