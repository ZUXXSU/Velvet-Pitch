import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderStill, renderVideo, contactSheet, closeBrowser, resolveScene, probe } from './lib/render.mjs'

const dir = join(dirname(fileURLToPath(import.meta.url)), 'scenes')
const [cmd, target, ...rest] = process.argv.slice(2)
const opt = {}
const pos = []
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) {
    const k = rest[i].slice(2)
    const nx = rest[i + 1]
    if (nx === undefined || nx.startsWith('--')) opt[k] = true
    else {
      opt[k] = nx
      i++
    }
  } else pos.push(rest[i])
}
const num = v => (v === undefined ? undefined : Number(v))
const params = {}
for (const k of ['ink', 'variant']) if (opt[k]) params[k] = opt[k]

async function main() {
  if (cmd === 'list') {
    for (const f of readdirSync(dir).filter(f => f.endsWith('.mjs'))) {
      const s = await resolveScene(f.replace('.mjs', ''))
      console.log(`${s.id}\t${s.width}x${s.height}\t${s.duration || '-'}s${s.loop ? '\tloop' : ''}`)
    }
  } else if (cmd === 'still') {
    const r = await renderStill({ scene: target, out: opt.out, theme: opt.theme || 'light', scale: num(opt.scale) || 1, transparent: !!opt.transparent, t: num(opt.t) ?? null, params })
    console.log(r)
  } else if (cmd === 'video') {
    const r = await renderVideo({ scene: target, out: opt.out, theme: opt.theme || 'light', fps: num(opt.fps) || 30, duration: num(opt.duration) || null, formats: (opt.formats || 'mp4').split(','), alpha: !!opt.alpha, loop: !!opt.loop, workers: num(opt.workers) || null, bg: opt.bg || '#FFB3D1', maxMB: num(opt.maxmb) || null, scale: num(opt.scale) || 1, params })
    console.log(r)
  } else if (cmd === 'sheet') {
    console.log(contactSheet(target, { n: num(opt.n) || 12, cols: num(opt.cols) || 4, out: opt.out, bg: opt.bg }))
  } else if (cmd === 'probe') {
    console.log(probe(target))
  } else {
    console.log('commands: list | still <scene> --out f [--scale n --transparent --theme dark --t sec --ink white] | video <scene> --out base [--fps --duration --formats mp4,webm --alpha --loop --bg #hex --workers n --maxmb n] | sheet <video> --out f [--n --cols --bg] | probe <file>')
  }
  await closeBrowser()
}

main().catch(async e => {
  console.error(e)
  await closeBrowser()
  process.exit(1)
})
