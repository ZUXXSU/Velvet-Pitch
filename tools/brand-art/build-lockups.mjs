import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { lockup, wordmark } from './lib/glyphs.mjs'
import { renderSvg, closeBrowser, ROOT } from './lib/render.mjs'

const dir = join(ROOT, 'branding', 'lockups')
mkdirSync(dir, { recursive: true })

const inks = ['colour', 'white', 'plum', 'mono']
const fillOf = { colour: 'gradient', white: '#FFFFFF', plum: '#3A0F2E', mono: '#000000' }

const jobs = []
for (const ink of inks) {
  jobs.push([`wordmark_single_line_${ink}`, wordmark({ layout: 'single', fill: fillOf[ink], pad: 0.08 }).svg, 3000])
  jobs.push([`wordmark_two_line_${ink}`, wordmark({ layout: 'two', fill: fillOf[ink], pad: 0.08 }).svg, 3000])
  jobs.push([`logo_horizontal_${ink}`, lockup({ kind: 'horizontal', ink }), 3000])
  jobs.push([`logo_stacked_${ink}`, lockup({ kind: 'stacked', ink }), 3000])
  jobs.push([`logo_square_concept_${ink}`, lockup({ kind: 'square', ink }), 3000])
}

for (const [name, svg, w] of jobs) {
  writeFileSync(join(dir, `${name}.svg`), svg)
  await renderSvg(svg, { width: w, out: join(dir, `${name}.png`), transparent: true })
}
await closeBrowser()
console.log(jobs.length)
