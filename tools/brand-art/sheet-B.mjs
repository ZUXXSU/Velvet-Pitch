import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderStill, closeBrowser } from './lib/render.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(root, '.local', 'brand-art', 'B')
const groups = { empty: ['empty', 4, 380], illustrations: ['illustrations', 3, 380], defaults: ['defaults', 3, 440], covers: ['covers', 3, 520], templates: ['templates', 5, 300] }
for (const [name, [dir, cols, cw]] of Object.entries(groups)) {
  if (process.argv[2] && process.argv[2] !== name) continue
  const files = readdirSync(join(out, 'out', dir)).filter(x => x.endsWith('.png'))
  const cells = files.map(x => `<div style="width:${cw}px"><img style="width:100%;display:block;background:${dir === 'empty' || dir === 'illustrations' ? '#fff' : 'none'}" src="data:image/png;base64,${readFileSync(join(out, 'out', dir, x)).toString('base64')}"><div style="font:14px sans-serif;color:#333">${x}</div></div>`).join('')
  const w = cols * (cw + 16) + 16
  const rows = Math.ceil(files.length / cols)
  const h = Math.min(4000, rows * (cw * 1.4 + 40) + 20)
  const html = `<!doctype html><html><body style="margin:0;background:#ddd"><div style="display:flex;flex-wrap:wrap;gap:16px;padding:16px;width:${w}px">${cells}</div></body></html>`
  await renderStill({ html, width: w, height: Math.round(h), out: join(out, `sheet_${name}.png`), params: {} })
}
await closeBrowser()
