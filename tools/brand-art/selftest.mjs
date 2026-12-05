import { existsSync, statSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { renderStill, renderVideo, probe, closeBrowser, checkLoop, ROOT } from './lib/render.mjs'

const dir = join(ROOT, '.local', 'brand-art', 'selftest')
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })

function assert(cond, msg) {
  if (!cond) throw new Error('FAIL ' + msg)
  console.log('ok   ' + msg)
}

try {
  const still = join(dir, 'still.png')
  await renderStill({ scene: 'selftest_scene', out: still, scale: 2 })
  assert(existsSync(still) && statSync(still).size > 5000, 'still written')

  const v = await renderVideo({ scene: 'selftest_scene', out: join(dir, 'clip'), formats: ['mp4', 'webm'], fps: 30, duration: 1 })
  const mp4 = probe(v.files[0])
  const webm = probe(v.files[1])
  assert(mp4.codec === 'h264' && mp4.pix_fmt === 'yuv420p' && mp4.width === 640 && mp4.height === 360, 'mp4 h264 yuv420p 640x360')
  assert(mp4.frames === 30 && Math.abs(mp4.duration - 1) < 0.05 && mp4.fps === 30, 'mp4 30 frames 1s 30fps')
  assert(webm.codec === 'vp9' && webm.frames === 30, 'webm vp9 30 frames')

  const a = await renderVideo({ scene: 'selftest_scene', out: join(dir, 'alpha'), formats: ['webm'], alpha: true, fps: 30, duration: 1 })
  assert(probe(a.files[0]).alpha, 'webm alpha flag')

  assert(await checkLoop({ scene: 'ornament_loop' }), 'ornament_loop seamless (frame 0 == frame T)')
  console.log('selftest passed')
  await closeBrowser()
} catch (e) {
  console.error(e.message)
  await closeBrowser()
  process.exit(1)
}
