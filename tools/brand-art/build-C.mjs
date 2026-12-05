import { copyFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { renderStill, renderVideo, closeBrowser, ROOT } from './lib/render.mjs'

const imgLocs = ['velvet_pitch_app/assets/images', 'frontend/apps/brand/public/images', 'frontend/apps/admin/public/images'].map(p => join(ROOT, p))
const vidLocs = ['velvet_pitch_app/assets/videos', 'frontend/apps/brand/public/videos', 'frontend/apps/admin/public/videos'].map(p => join(ROOT, p))
const tmp = join(ROOT, '.local/brand-art/C/out')
mkdirSync(tmp, { recursive: true })

const stills = []
for (const v of ['creator_1', 'creator_2', 'creator_3', 'brand_1', 'brand_2', 'brand_3']) stills.push({ id: `onboarding/${v}.png`, scene: 'C-slide', params: { variant: v } })
for (const v of ['creator', 'brand']) {
  stills.push({ id: `onboarding/role_${v}.png`, scene: 'C-role', params: { variant: v } })
  stills.push({ id: `auth/${v}_hero.png`, scene: 'C-authhero', params: { variant: v } })
  stills.push({ id: `onboarding/poster_${v}_intro.png`, scene: 'C-intro', params: { variant: v }, t: 0 })
}
for (const [th, sfx] of [['light', ''], ['dark', '_dark']]) {
  stills.push({ id: `auth/web_auth_panel${sfx}.png`, scene: 'C-panel', theme: th, t: 0 })
  stills.push({ id: `auth/admin_login_bg${sfx}.png`, scene: 'C-admin', theme: th, t: 0 })
  stills.push({ id: `marketing/landing_hero${sfx}.png`, scene: 'C-hero', theme: th, t: 0 })
}

const videos = []
for (const [th, sfx] of [['light', ''], ['dark', '_dark']]) {
  videos.push({ id: `marketing/landing_hero_loop${sfx}`, scene: 'C-hero', theme: th, maxMB: 2.8 })
  videos.push({ id: `auth/brand_loop${sfx}`, scene: 'C-panel', theme: th, maxMB: 2.3 })
  videos.push({ id: `auth/admin_login_loop${sfx}`, scene: 'C-admin', theme: th, maxMB: 2.8 })
}
for (const v of ['creator', 'brand']) videos.push({ id: `onboarding/${v}_intro`, scene: 'C-intro', params: { variant: v }, maxMB: 2.3 })

const only = process.argv[2] || ''
const report = { stills: {}, videos: {} }

function fanOut(src, locs, rel) {
  for (const l of locs) {
    const d = join(l, rel)
    mkdirSync(dirname(d), { recursive: true })
    copyFileSync(src, d)
  }
}

if (only !== 'videos') {
  for (const s of stills) {
    const out = join(tmp, s.id.replace(/\//g, '_'))
    const r = await renderStill({ scene: s.scene, out, theme: s.theme || 'light', t: s.t ?? null, params: s.params || {} })
    fanOut(out, imgLocs, s.id)
    report.stills[s.id] = { ms: r.ms }
    console.log('still', s.id, r.ms)
  }
}

if (only !== 'stills') {
  for (const v of videos) {
    if (process.argv[3] && !v.id.includes(process.argv[3])) continue
    const base = join(tmp, v.id.replace(/\//g, '_'))
    const r = await renderVideo({ scene: v.scene, out: base, theme: v.theme || 'light', fps: 24, formats: ['mp4', 'webm'], workers: 2, maxMB: v.maxMB, params: v.params || {} })
    for (const ext of ['mp4', 'webm']) fanOut(`${base}.${ext}`, vidLocs, `${v.id}.${ext}`)
    report.videos[v.id] = { ms: r.ms, frames: r.frames }
    console.log('video', v.id, r.ms)
  }
}

const file = join(ROOT, 'branding/generated/C.json')
let prev = { stills: {}, videos: {} }
if (existsSync(file)) prev = JSON.parse((await import('node:fs')).readFileSync(file, 'utf8'))
writeFileSync(file, JSON.stringify({ stills: { ...prev.stills, ...report.stills }, videos: { ...prev.videos, ...report.videos } }, null, 2))
await closeBrowser()
