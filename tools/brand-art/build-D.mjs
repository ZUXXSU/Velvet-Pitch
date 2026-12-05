import { mkdirSync, copyFileSync, renameSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { renderStill, renderVideo, closeBrowser, probe, ROOT } from './lib/render.mjs'

const sc = n => join(ROOT, 'tools', 'brand-art', 'scenes', `${n}.mjs`)
const out = join(ROOT, '.local', 'brand-art', 'D', 'out')
mkdirSync(out, { recursive: true })
const imgLocs = ['velvet_pitch_app/assets/images', 'frontend/apps/brand/public/images', 'frontend/apps/admin/public/images']
const vidLocs = ['velvet_pitch_app/assets/videos', 'frontend/apps/brand/public/videos', 'frontend/apps/admin/public/videos']

const jobs = [
  { id: 'splash_bg', kind: 'still', scene: 'D-splash_bg', theme: 'light', rel: 'brand/splash_bg.png', locs: imgLocs },
  { id: 'splash_bg_dark', kind: 'still', scene: 'D-splash_bg', theme: 'dark', rel: 'brand/splash_bg_dark.png', locs: imgLocs },
  { id: 'og_image', kind: 'still', scene: 'D-og', theme: 'light', rel: 'brand/og_image.png', locs: imgLocs },
  { id: 'poster_how_it_works', kind: 'still', scene: 'D-how', theme: 'light', rel: 'marketing/poster_how_it_works.png', locs: imgLocs },
  { id: 'splash_logo_reveal', kind: 'video', scene: 'D-splash', theme: 'light', rel: 'brand/splash_logo_reveal', fps: 24, formats: ['mp4', 'webm'], maxMB: 1.3, locs: vidLocs },
  { id: 'splash_logo_reveal_dark', kind: 'video', scene: 'D-splash', theme: 'dark', rel: 'brand/splash_logo_reveal_dark', fps: 24, formats: ['mp4', 'webm'], maxMB: 1.3, locs: vidLocs },
  { id: 'how_it_works', kind: 'video', scene: 'D-how', theme: 'light', rel: 'marketing/how_it_works', fps: 24, formats: ['mp4', 'webm'], locs: vidLocs },
  { id: 'payout_celebration', kind: 'video', scene: 'D-payout', theme: 'light', rel: 'illustrations/payout_celebration', fps: 24, formats: ['mp4', 'webm'], alpha: true, bg: '#FFD9EA', maxMB: 0.62, locs: vidLocs },
  { id: 'wordmark_write_on_single', kind: 'video', scene: 'wordmark_write_single', rel: 'wordmark_write_on_single', fps: 30, formats: ['mp4', 'webm'], alpha: true, bg: '#FFB3D1', pink: true, locs: ['branding/videos'] },
  { id: 'wordmark_write_on_two_line', kind: 'video', scene: 'wordmark_write_two_line', rel: 'wordmark_write_on_two_line', fps: 30, formats: ['mp4', 'webm'], alpha: true, bg: '#FFB3D1', pink: true, locs: ['branding/videos'] },
  { id: 'logo_sting_square', kind: 'video', scene: 'logo_sting_square', theme: 'light', rel: 'logo_sting_square', fps: 30, formats: ['mp4', 'webm'], locs: ['branding/videos'] },
  { id: 'logo_sting_vertical', kind: 'video', scene: 'D-sting_vertical', theme: 'light', rel: 'logo_sting_vertical', fps: 30, formats: ['mp4'], locs: ['branding/videos'] },
  { id: 'lower_third_title', kind: 'video', scene: 'D-lower_third', theme: 'light', rel: 'lower_third_title', fps: 30, formats: ['mp4', 'webm'], alpha: true, bg: '#FFB3D1', locs: ['branding/videos'] },
  { id: 'end_card_vertical', kind: 'video', scene: 'D-end_vertical', theme: 'light', rel: 'end_card_vertical', fps: 30, formats: ['mp4'], locs: ['branding/videos'] },
  { id: 'loading_loop', kind: 'video', scene: 'D-loading', theme: 'light', rel: 'loading_loop', fps: 30, formats: ['webm'], alpha: true, loop: true, locs: ['branding/videos'] }
]

const want = process.argv.slice(2)
const manifestPath = join(ROOT, 'branding', 'generated', 'D.json')
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
mkdirSync(dirname(manifestPath), { recursive: true })

for (const j of jobs) {
  if (want.length && !want.includes(j.id)) continue
  const t0 = Date.now()
  const files = []
  if (j.kind === 'still') {
    const f = join(out, j.rel.replace(/\//g, '_'))
    await renderStill({ scene: sc(j.scene), theme: j.theme, out: f })
    files.push({ src: f, rel: j.rel })
  } else {
    const base = join(out, j.rel.replace(/\//g, '_'))
    await renderVideo({ scene: sc(j.scene), theme: j.theme || 'light', out: base, fps: j.fps, formats: j.formats, alpha: !!j.alpha, loop: !!j.loop, bg: j.bg || '#FFB3D1', maxMB: j.maxMB || null, workers: 2 })
    for (const fmt of j.formats) {
      let src = `${base}.${fmt}`
      let rel = `${j.rel}.${fmt}`
      if (j.pink && fmt === 'mp4') {
        const np = `${base}_pink.mp4`
        renameSync(src, np)
        src = np
        rel = `${j.rel}_pink.mp4`
      }
      files.push({ src, rel })
    }
  }
  const entries = []
  for (const f of files) {
    for (const loc of j.locs) {
      const dest = join(ROOT, loc, f.rel)
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(f.src, dest)
    }
    const info = f.src.endsWith('.png') ? {} : probe(f.src)
    entries.push({ file: f.rel, locations: j.locs, ...info })
  }
  manifest[j.id] = { scene: j.scene, theme: j.theme || null, seconds: Math.round((Date.now() - t0) / 100) / 10, files: entries }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  console.log(j.id, manifest[j.id].seconds + 's')
}
await closeBrowser()
