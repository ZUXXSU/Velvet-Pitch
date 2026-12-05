import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { probe, ROOT } from './lib/render.mjs'

const imgLocs = ['velvet_pitch_app/assets/images', 'frontend/apps/brand/public/images', 'frontend/apps/admin/public/images']
const vidLocs = ['velvet_pitch_app/assets/videos', 'frontend/apps/brand/public/videos', 'frontend/apps/admin/public/videos']
const MB3 = 3 * 1024 * 1024
let fails = 0
const bad = m => {
  fails++
  console.log('FAIL', m)
}
const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex')

const images = [['brand/splash_bg.png', 1290, 2796], ['brand/splash_bg_dark.png', 1290, 2796], ['brand/og_image.png', 1200, 630], ['marketing/poster_how_it_works.png', 1920, 1080]]
for (const [rel, w, h] of images) {
  const hashes = new Set()
  for (const loc of imgLocs) {
    const f = join(ROOT, loc, rel)
    if (!existsSync(f)) {
      bad(`${f} missing`)
      continue
    }
    const b = readFileSync(f)
    const pw = b.readUInt32BE(16)
    const ph = b.readUInt32BE(20)
    if (pw !== w || ph !== h) bad(`${rel} ${pw}x${ph} expected ${w}x${h}`)
    if (b.length > MB3) bad(`${rel} ${b.length} bytes`)
    hashes.add(sha(f))
  }
  if (hashes.size !== 1) bad(`${rel} copies differ`)
}

const v = (rel, w, h, dur, fps, locs, o = {}) => ({ rel, w, h, dur, fps, locs, ...o })
const videos = [
  v('brand/splash_logo_reveal.mp4', 1290, 2796, 3, 24, vidLocs),
  v('brand/splash_logo_reveal.webm', 1290, 2796, 3, 24, vidLocs),
  v('brand/splash_logo_reveal_dark.mp4', 1290, 2796, 3, 24, vidLocs),
  v('brand/splash_logo_reveal_dark.webm', 1290, 2796, 3, 24, vidLocs),
  v('marketing/how_it_works.mp4', 1920, 1080, 34, 24, vidLocs),
  v('marketing/how_it_works.webm', 1920, 1080, 34, 24, vidLocs),
  v('illustrations/payout_celebration.mp4', 800, 800, 3, 24, vidLocs),
  v('illustrations/payout_celebration.webm', 800, 800, 3, 24, vidLocs, { alpha: true }),
  v('wordmark_write_on_single.webm', 1920, 1080, 4, 30, ['branding/videos'], { alpha: true }),
  v('wordmark_write_on_single_pink.mp4', 1920, 1080, 4, 30, ['branding/videos']),
  v('wordmark_write_on_two_line.webm', 1920, 1080, 4, 30, ['branding/videos'], { alpha: true }),
  v('wordmark_write_on_two_line_pink.mp4', 1920, 1080, 4, 30, ['branding/videos']),
  v('logo_sting_square.mp4', 1080, 1080, 5, 30, ['branding/videos']),
  v('logo_sting_square.webm', 1080, 1080, 5, 30, ['branding/videos']),
  v('logo_sting_vertical.mp4', 1080, 1920, 5, 30, ['branding/videos']),
  v('lower_third_title.mp4', 1920, 1080, 3, 30, ['branding/videos']),
  v('lower_third_title.webm', 1920, 1080, 3, 30, ['branding/videos'], { alpha: true }),
  v('end_card_vertical.mp4', 1080, 1920, 4, 30, ['branding/videos']),
  v('loading_loop.webm', 512, 512, 2, 30, ['branding/videos'], { alpha: true })
]
for (const x of videos) {
  const hashes = new Set()
  for (const loc of x.locs) {
    const f = join(ROOT, loc, x.rel)
    if (!existsSync(f)) {
      bad(`${f} missing`)
      continue
    }
    const p = probe(f)
    const mp4 = x.rel.endsWith('.mp4')
    if (p.width !== x.w || p.height !== x.h) bad(`${x.rel} ${p.width}x${p.height}`)
    if (Math.abs(p.duration - x.dur) > 0.1) bad(`${x.rel} duration ${p.duration}`)
    if (Math.abs(p.fps - x.fps) > 0.01) bad(`${x.rel} fps ${p.fps}`)
    if (mp4 && (p.codec !== 'h264' || p.pix_fmt !== 'yuv420p')) bad(`${x.rel} codec ${p.codec} ${p.pix_fmt}`)
    if (!mp4 && p.codec !== 'vp9') bad(`${x.rel} codec ${p.codec}`)
    if (x.alpha && !p.alpha) bad(`${x.rel} no alpha_mode`)
    const size = statSync(f).size
    if (size > MB3) bad(`${x.rel} ${size} bytes`)
    hashes.add(sha(f))
  }
  if (hashes.size > 1) bad(`${x.rel} copies differ`)
}

const files = [...readdirSync(join(ROOT, 'tools/brand-art/scenes')).filter(n => n.startsWith('D-')).map(n => join('tools/brand-art/scenes', n)), 'tools/brand-art/build-D.mjs', 'tools/brand-art/verify-D.mjs', 'tools/brand-art/lib/ext-D.mjs']
for (const rel of files) {
  readFileSync(join(ROOT, rel), 'utf8').split('\n').forEach((l, i) => {
    if (/(^|\s)\/\/(?!\/)/.test(l) || /\/\*/.test(l)) bad(`${rel}:${i + 1} comment`)
  })
}
console.log(fails ? `${fails} failures` : 'all checks passed')
process.exit(fails ? 1 : 0)
