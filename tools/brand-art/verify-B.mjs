import { readFileSync, statSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dests = ['velvet_pitch_app/assets/images', 'frontend/apps/brand/public/images', 'frontend/apps/admin/public/images']
const man = JSON.parse(readFileSync(join(root, 'branding/generated/B.json'), 'utf8'))
const opaque = new Set(['defaults', 'covers', 'templates'])
let fails = 0
const bad = m => {
  fails++
  console.log('FAIL', m)
}

function alphaRange(buf) {
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  const ct = buf[25]
  if (ct !== 6) return { w, h, min: 255, max: 255 }
  let o = 8
  const idat = []
  while (o < buf.length) {
    const len = buf.readUInt32BE(o)
    const t = buf.toString('ascii', o + 4, o + 8)
    if (t === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len))
    o += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * 4 + 1
  const rows = []
  let prev = Buffer.alloc(w * 4)
  let min = 255
  let max = 0
  for (let y = 0; y < h; y++) {
    const ft = raw[y * stride]
    const line = Buffer.from(raw.subarray(y * stride + 1, (y + 1) * stride))
    for (let i = 0; i < line.length; i++) {
      const a = i >= 4 ? line[i - 4] : 0
      const b = prev[i]
      const c = i >= 4 ? prev[i - 4] : 0
      let v = line[i]
      if (ft === 1) v += a
      else if (ft === 2) v += b
      else if (ft === 3) v += (a + b) >> 1
      else if (ft === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      line[i] = v & 255
    }
    for (let x = 3; x < line.length; x += 4) {
      if (line[x] < min) min = line[x]
      if (line[x] > max) max = line[x]
    }
    prev = line
    rows.push(line)
  }
  return { w, h, min, max }
}

for (const m of man) {
  const [w, h] = m.px.split('x').map(Number)
  const files = dests.map(d => join(root, d, m.path))
  const bufs = []
  for (const f of files) {
    if (!existsSync(f)) {
      bad(`${m.id} missing ${f}`)
      continue
    }
    bufs.push(readFileSync(f))
    if (statSync(f).size > 600 * 1024) bad(`${m.id} too large`)
  }
  if (bufs.length !== 3) continue
  if (!bufs.every(b => b.equals(bufs[0]))) bad(`${m.id} copies differ`)
  const r = alphaRange(bufs[0])
  if (r.w !== w || r.h !== h) bad(`${m.id} size ${r.w}x${r.h}`)
  const isOpaque = opaque.has(m.path.split('/')[0])
  if (isOpaque && r.min !== 255) bad(`${m.id} should be opaque`)
  if (!isOpaque && r.min === 255) bad(`${m.id} should have transparency`)
}
console.log(`checked ${man.length} ids, ${fails} failures`)
process.exit(fails ? 1 : 0)
