import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, basename } from 'node:path'
import { inflateSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { ROOT, FFMPEG, renderStill, closeBrowser } from './lib/render.mjs'
import { doc } from './lib/layout.mjs'

const OUT = join(ROOT, 'branding', 'kit')
const SHEETS = join(ROOT, '.local', 'brand-art', 'K')
const meta = JSON.parse(readFileSync(join(ROOT, 'branding', 'generated', 'K-meta.json'), 'utf8'))
const readme = readFileSync(join(OUT, 'README.md'), 'utf8')
const errors = []

function walk(dir) {
  const out = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else out.push(p)
  }
  return out
}

function header(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), depth: buf[24], ct: buf[25], interlace: buf[28] }
}

function chunks(buf) {
  const out = []
  let o = 8
  while (o < buf.length) {
    const len = buf.readUInt32BE(o)
    out.push([buf.toString('ascii', o + 4, o + 8), buf.subarray(o + 8, o + 8 + len)])
    o += 12 + len
  }
  return out
}

function alphaStats(buf, h) {
  const idat = Buffer.concat(chunks(buf).filter(c => c[0] === 'IDAT').map(c => c[1]))
  const raw = inflateSync(idat)
  const bpp = 4
  const stride = h.w * bpp
  let prev = Buffer.alloc(stride)
  let min = 255
  let corner = 255
  let o = 0
  for (let y = 0; y < h.h; y++) {
    const ft = raw[o++]
    const cur = Buffer.from(raw.subarray(o, o + stride))
    o += stride
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let v = cur[i]
      if (ft === 1) v += a
      else if (ft === 2) v += b
      else if (ft === 3) v += (a + b) >> 1
      else if (ft === 4) {
        const pp = a + b - c
        const pa = Math.abs(pp - a)
        const pb = Math.abs(pp - b)
        const pc = Math.abs(pp - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[i] = v & 255
    }
    for (let x = 0; x < h.w; x++) min = Math.min(min, cur[x * 4 + 3])
    if (y === 0) corner = cur[3]
    prev = cur
  }
  return { min, corner }
}

const files = walk(OUT).map(p => relative(OUT, p)).filter(r => r !== 'README.md').sort()
const listed = [...readme.matchAll(/^\| `([^`]+)`/gm)].map(m => m[1]).sort()
if (JSON.stringify(files) !== JSON.stringify(listed)) errors.push(`README mismatch: files ${files.length}, listed ${listed.length}`)
for (const r of Object.keys(meta)) if (!existsSync(join(OUT, r))) errors.push(`missing ${r}`)

const groups = {}
let total = 0
for (const r of files) {
  const p = join(OUT, r)
  const size = statSync(p).size
  total += size
  const m = meta[r]
  if (!m) { errors.push(`no meta ${r}`); continue }
  groups[m.group] = (groups[m.group] || 0) + 1
  if (size > 1.5 * 1024 * 1024) errors.push(`too big ${r} ${size}`)
  if (r.endsWith('.svg')) continue
  const buf = readFileSync(p)
  const hd = header(buf)
  if (hd.w !== m.w || hd.h !== m.h) errors.push(`px ${r}: ${hd.w}x${hd.h} expected ${m.w}x${m.h}`)
  const nameDim = r.match(/_(\d+)x(\d+)(?:_|\.)/)
  if (nameDim && (Number(nameDim[1]) !== hd.w || Number(nameDim[2]) !== hd.h)) errors.push(`name vs px ${r}`)
  const tr = chunks(buf).some(c => c[0] === 'tRNS')
  if (m.transparent) {
    if (hd.ct !== 6 || hd.depth !== 8 || hd.interlace) { errors.push(`transparent format ${r}`); continue }
    const a = alphaStats(buf, hd)
    if (a.corner !== 0) errors.push(`corner not transparent ${r}`)
  } else if (hd.ct === 6 || tr) errors.push(`opaque has alpha ${r}`)
}

const src = ['lib/ext-K.mjs', 'build-K.mjs', ...readdirSync(join(ROOT, 'tools', 'brand-art', 'scenes')).filter(f => f.startsWith('K-')).map(f => `scenes/${f}`)]
for (const f of src) {
  const t = readFileSync(join(ROOT, 'tools', 'brand-art', f), 'utf8')
  t.split('\n').forEach((line, i) => {
    const s = line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`|\/(?:[^/\\\n]|\\.)+\/[gimsuy]*(?=[.,;)\s])/g, '""')
    if (/\/\/|\/\*|\*\//.test(s)) errors.push(`comment ${f}:${i + 1}`)
  })
}

mkdirSync(SHEETS, { recursive: true })
const byGroup = {}
for (const r of files) if (meta[r] && !r.endsWith('.svg')) (byGroup[meta[r].group] = byGroup[meta[r].group] || []).push(r)
const thumbDir = join(SHEETS, 'thumbs')
mkdirSync(thumbDir, { recursive: true })
for (const [g, list] of Object.entries(byGroup)) {
  const per = 18
  for (let part = 0; part * per < list.length; part++) {
    const sub = list.slice(part * per, part * per + per)
    const cell = 440
    const cols = 6
    const imgs = sub.map((r, i) => {
      const t = join(thumbDir, `${g}_${part}_${i}.png`)
      spawnSync(FFMPEG, ['-y', '-v', 'error', '-i', join(OUT, r), '-vf', `scale=${cell - 20}:${cell - 60}:force_original_aspect_ratio=decrease`, t])
      const uri = `data:image/png;base64,${readFileSync(t).toString('base64')}`
      return `<div style="width:${cell}px;height:${cell}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px"><img src="${uri}" style="max-width:${cell - 20}px;max-height:${cell - 60}px;outline:1px solid rgba(0,0,0,.25)"><div style="font:16px sans-serif;color:#222">${basename(r).slice(0, 44)}</div></div>`
    }).join('')
    const rows = Math.ceil(sub.length / cols)
    const body = `<div style="width:${cols * cell}px;height:${rows * cell}px;display:flex;flex-wrap:wrap;background:repeating-conic-gradient(#b8b8b8 0 25%,#d8d8d8 0 50%) 0 0/40px 40px">${imgs}</div>`
    await renderStill({ html: doc({ width: cols * cell, height: rows * cell, body, bg: '#ccc' }), width: cols * cell, height: rows * cell, out: join(SHEETS, `sheet_${g}_${part + 1}.png`) })
  }
}
await closeBrowser()
writeFileSync(join(SHEETS, 'verify.txt'), errors.join('\n'))
console.log(errors.length ? errors.join('\n') : 'OK')
console.log(JSON.stringify(groups), (total / 1048576).toFixed(1) + ' MB')
