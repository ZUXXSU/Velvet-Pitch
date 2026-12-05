import { readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { ROOT, FFPROBE } from './lib/render.mjs'

const imgLocs = ['velvet_pitch_app/assets/images', 'frontend/apps/brand/public/images', 'frontend/apps/admin/public/images']
const vidLocs = ['velvet_pitch_app/assets/videos', 'frontend/apps/brand/public/videos', 'frontend/apps/admin/public/videos']
const images = {
  'onboarding/creator_1.png': [1080, 1350], 'onboarding/creator_2.png': [1080, 1350], 'onboarding/creator_3.png': [1080, 1350],
  'onboarding/brand_1.png': [1080, 1350], 'onboarding/brand_2.png': [1080, 1350], 'onboarding/brand_3.png': [1080, 1350],
  'onboarding/role_creator.png': [1200, 800], 'onboarding/role_brand.png': [1200, 800],
  'auth/creator_hero.png': [1600, 1200], 'auth/brand_hero.png': [1600, 1200],
  'auth/web_auth_panel.png': [1200, 1600], 'auth/web_auth_panel_dark.png': [1200, 1600],
  'auth/admin_login_bg.png': [1920, 1080], 'auth/admin_login_bg_dark.png': [1920, 1080],
  'marketing/landing_hero.png': [1920, 1080], 'marketing/landing_hero_dark.png': [1920, 1080],
  'onboarding/poster_creator_intro.png': [1080, 1920], 'onboarding/poster_brand_intro.png': [1080, 1920]
}
const videos = {
  'marketing/landing_hero_loop': [1920, 1080, 8, 3], 'marketing/landing_hero_loop_dark': [1920, 1080, 8, 3],
  'auth/brand_loop': [1200, 1600, 6, 2.5], 'auth/brand_loop_dark': [1200, 1600, 6, 2.5],
  'auth/admin_login_loop': [1920, 1080, 8, 3], 'auth/admin_login_loop_dark': [1920, 1080, 8, 3],
  'onboarding/creator_intro': [1080, 1920, 12, 3], 'onboarding/brand_intro': [1080, 1920, 12, 3]
}
let bad = 0
const fail = m => {
  bad++
  console.log('FAIL', m)
}
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex')

for (const [rel, [w, h]] of Object.entries(images)) {
  const hashes = new Set()
  for (const l of imgLocs) {
    const p = join(ROOT, l, rel)
    if (!existsSync(p)) {
      fail(`missing ${p}`)
      continue
    }
    const b = readFileSync(p)
    if (b.readUInt32BE(16) !== w || b.readUInt32BE(20) !== h) fail(`size ${p}`)
    if (b.length > 4 * 1024 * 1024) fail(`budget ${p}`)
    hashes.add(sha(p))
  }
  if (hashes.size > 1) fail(`copies differ ${rel}`)
}

for (const [id, [w, h, d, mb]] of Object.entries(videos)) {
  for (const ext of ['mp4', 'webm']) {
    const hashes = new Set()
    for (const l of vidLocs) {
      const p = join(ROOT, l, `${id}.${ext}`)
      if (!existsSync(p)) {
        fail(`missing ${p}`)
        continue
      }
      const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,pix_fmt:format=duration', '-of', 'json', p])
      const j = JSON.parse(r.stdout)
      const s = j.streams[0]
      const [a, c] = s.r_frame_rate.split('/').map(Number)
      if (s.width !== w || s.height !== h) fail(`res ${p}`)
      if (Math.abs(a / c - 24) > 0.01) fail(`fps ${p}`)
      if (Math.abs(Number(j.format.duration) - d) > 0.1) fail(`duration ${p} ${j.format.duration}`)
      if (s.codec_name !== (ext === 'mp4' ? 'h264' : 'vp9')) fail(`codec ${p}`)
      if (statSync(p).size > mb * 1024 * 1024) fail(`budget ${p} ${statSync(p).size}`)
      hashes.add(sha(p))
    }
    if (hashes.size > 1) fail(`copies differ ${id}.${ext}`)
  }
}

const src = ['build-C.mjs', 'lib/ext-C.mjs', 'scenes/C-slide.mjs', 'scenes/C-hero.mjs', 'scenes/C-panel.mjs', 'scenes/C-admin.mjs', 'scenes/C-illus.mjs', 'scenes/C-role.mjs', 'scenes/C-authhero.mjs', 'scenes/C-intro.mjs']
for (const f of src) {
  const t = readFileSync(join(ROOT, 'tools/brand-art', f), 'utf8')
  if (/(^|[^:'"`\\])\/\/|\/\*|<!--/m.test(t.replace(/https?:\/\/\S+/g, '').replace(/'\/\/'/g, ''))) fail(`comment-like text in ${f}`)
}
console.log(bad ? `${bad} failures` : 'verify-C ok')
process.exit(bad ? 1 : 0)
