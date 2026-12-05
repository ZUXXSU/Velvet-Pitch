import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'fonts')

const faces = [
  { family: 'Great Vibes', file: 'GreatVibes-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'Fraunces', file: 'Fraunces.ttf', weight: '100 900', style: 'normal' },
  { family: 'Fraunces', file: 'Fraunces-Italic.ttf', weight: '100 900', style: 'italic' },
  { family: 'Figtree', file: 'Figtree.ttf', weight: '300 900', style: 'normal' }
]

let cache = null

export function fontCss() {
  if (cache) return cache
  cache = faces
    .map(f => {
      const b64 = readFileSync(join(dir, f.file)).toString('base64')
      return `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.style};src:url(data:font/ttf;base64,${b64}) format('truetype');font-display:block}`
    })
    .join('\n')
  return cache
}

export const families = {
  script: "'Great Vibes',cursive",
  display: "'Fraunces',serif",
  body: "'Figtree',sans-serif"
}

export const fontLoadList = [
  "400 40px 'Great Vibes'",
  "600 40px 'Fraunces'",
  "italic 600 40px 'Fraunces'",
  "500 40px 'Figtree'",
  "700 40px 'Figtree'"
]
