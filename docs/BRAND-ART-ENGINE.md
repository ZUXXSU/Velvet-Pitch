# Brand-art engine (`tools/brand-art/`)

Deterministic, programmatic images and videos for Velvet Pitch from the logo (V + star on `#FF40FF`) and the Great Vibes title. Node 24 ESM, zero comments, no installs: Node built-ins plus `playwright-core` (from `backend/node_modules`) and ffmpeg. Env per call: `export NVM_DIR=/Volumes/KRYPTIX/.nvm; . "$NVM_DIR/nvm.sh"; nvm use 24`.

## CLI
```
node tools/brand-art/cli.mjs list
node tools/brand-art/cli.mjs still <scene> --out f.png [--scale 2 --transparent --theme dark --t 1.5 --ink white]
node tools/brand-art/cli.mjs video <scene> --out base [--fps 30 --duration 5 --formats mp4,webm --alpha --loop --bg "#FFB3D1" --workers 4 --maxmb 2 --scale 1]
node tools/brand-art/cli.mjs sheet <video> --out sheet.png [--n 12 --cols 4 --bg "#FFB3D1"]
node tools/brand-art/cli.mjs probe <file>
node tools/brand-art/selftest.mjs
node tools/brand-art/build-lockups.mjs
```
`--out` for video is a base path; `.mp4`/`.webm` is appended per format (a given extension is stripped). Scratch output goes to `.local/brand-art/`.

## Add a scene
Create `tools/brand-art/scenes/<id>.mjs`:
```js
import { doc, backdrop, text } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

export default {
  id: 'my_scene',
  width: 1080,
  height: 1920,
  duration: 5,
  loop: false,
  build({ theme, width, height, duration, loop }) {
    const body = backdrop({ theme, width, height, glitter: 30 }) + ornamentEl('heart', { x: 540, y: 900, size: 240, clay: true, cls: 'h' })
    return doc({ width, height, theme, body })
  },
  timeline(VP, tl, ctx) {
    VP.popIn(tl, document.querySelector('.h'), { at: 0.3, dur: 0.7 })
  }
}
```
- `build` runs in Node and returns HTML (body fragment or full doc). Use `doc()` for fonts and the `#root` canvas.
- `timeline(VP, tl, ctx)` is serialised with `toString()` and runs in the page: it must be self-contained (no closures over module imports). Pass data via the `build` HTML (classes, data attributes) or `params`.
- Optional `stillT` seconds for stills (default end of timeline). Scene params: `--ink`, `--variant` reach `build` and `ctx`.

## Determinism
- Each frame: `window.__seek(t)` sets `animation.currentTime` on every registered WAAPI animation (paused, `fill: both`) and runs tick callbacks. Never use `setTimeout`, `Date`, `Math.random`, CSS animations/transitions or `requestAnimationFrame` in scenes.
- Randomness only via `rng(seed)` (mulberry32). Fonts are base64 embedded; `document.fonts.load` + `ready` run before frame 0.
- Compose motion with separate CSS properties (`translate`, `scale`, `rotate`, `opacity`), not `transform`, so animations stack. Idle loops use `composite: 'add'` for `translate`/`rotate`. Do not stack two animations on the same property of one element except via `add`.
- SVG elements: set `transform-box: fill-box; transform-origin: center` to scale around centre.

## Loops
`loop: true` (or `--loop`): frame count is `duration*fps`, last frame is one step before the start. Every repeating motion must have a period that divides `duration` (`tl.checkPeriod` warns). Use `iterations: Infinity` primitives (`floatLoop`, `orbit`, `twinkle`) and linear 360 degree rotation. `checkLoop({scene})` asserts frame 0 equals frame T byte for byte.

## API: lib/tokens.mjs
`logo`, `wordmarkGradients` (light `#FF40FF` to `#A818A8`, dark `#FF40FF` to `#FFA6FF`), `palettes.light|dark` (bg stops, glow, surface, chip, ink, accent, lavender, gold, status colours, shadow), `brand`, `ornamentColors`, `theme(name)`, `bgGradientCss(p, angle)`.

## lib/fonts.mjs
`fontCss()` cached `@font-face` for Great Vibes, Fraunces (+ italic), Figtree. `families` = `{script, display, body}`. `fontLoadList`.

## lib/glyphs.mjs
- `logoMark({variant, size, id, write})` SVG. Variants: `colour`, `white`, `plum`, `dark`, `mono` (knock-out). `write:true` makes the V stroke-drawable (`.mk-disc .mk-v .mk-star`). `markParts()` returns `{defs, body}`; `markBox`.
- `wordmark({layout:'single'|'two', fill:'gradient'|'#hex', theme, id, write, pad, underline, strokeWidth})` returns `{svg, viewBox, width, height, count, box}`. Write mode: each glyph is `path.g[data-w]` with `pathLength=1`, plus `.pen` dot and optional `.swoosh`. `wordmarkParts()` for composition.
- `lockup({kind:'horizontal'|'stacked'|'square', ink:'colour'|'white'|'plum'|'mono', pad})` SVG string. `swooshPath`, `paths` (raw JSON), `markVariants`.

## lib/ornaments.mjs
`names` (heart, heartOutline, sparkle4, sparkleCluster, bow, ribbonCurl, pearl, glitter, coin, confetti, crown, flower, petal, star5). `ornamentSvg(name, {size, color, color2, seed, clay, rot, stroke})`, `ornamentEl(name, {x, y, size, rot, cls, style, ...})` absolute positioned centred div, `scatter({seed, n, width, height, names, min, max, margin, clay, avoid})` returns placement specs, `ornament()`, `shade(hex, amt)`. `clay:true` adds soft gradient, highlight and drop shadow.

## lib/icons.mjs
46 line icons (24 grid). `icon(name, {size, color, stroke, solid, x, y})`, `iconNames`, `iconPaths`. `solid` applies to heart, star, play, bell, bag, tag, alert, file, home, message, megaphone, receipt, sparkles, trophy.

## lib/layout.mjs
`doc({width, height, theme, body, css, transparent, bg})`, `abs`, `text(str, {font, size, weight, color, italic, x, y, w, align, fit, lh, ls})` (`fit` shrinks to width at load), `gradientText`, `backdrop({theme, width, height, seed, glitter, bokeh, grain, glow, gradient})`, `glassCard`, `pill`, `chip`, `avatar`, `statTile`, `campaignCard`, `creatorCard`, `notification`, `invoiceRow`, plus `rng, ease, wrap, pingPong, lerp, clamp`. Glitter elements have class `.glit`, bokeh `.bokeh`.

## lib/motion.mjs (page runtime `VP`; times in seconds)
| Primitive | Params |
|---|---|
| `new Timeline(duration, {loop})` | `.add(el, kf, {at, dur, easing, iterations, iterationStart, composite, fill})`, `.tick(fn)`, `.seek(t)`, `.sequence(items, {overlap, transition})` |
| `popIn(tl, el, {at, dur, from, rot, easing})` | scale+fade overshoot |
| `burstFromCentre(tl, el, {at, dur, origin:{x,y}, rot, idle, amp, period, phase, twinkle})` | burst then idle |
| `floatLoop(tl, el, {amp, ampX, period, phase, tilt})`, `orbit(tl, el, {rx, ry, period, phase})`, `twinkle(tl, el, {period, phase, min, scaleMin})`, `parallax(tl, els, {depths, rx, ry, period})` | loop-safe idle |
| `writeOn(tl, root, {at, dur, tail, pen, overlap})` | glyph stroke draw, pen tip, fill fade; returns slots |
| `strokeDraw(tl, path, {at, dur, fillAfter, tail})` | one path |
| `lightSweep(tl, host, {at, dur, angle, widthFrac, color, period})` | shine |
| `kenBurns(tl, el, {from:{s,x,y}, to})`, `fade`, `slide({from, dist, out})`, `reveal({dir:'left|right|up|down|circle', out})` | transitions |
| `kineticText(tl, el, {mode:'word'|'letter', stagger, dur, from:'up'|'scale'})` | splits text |
| `counter(tl, el, {from, to, dur, decimals, prefix, suffix})` | tick-up |
| `confettiBurst(tl, host, {n, seed, x, y, angle, speed, gravity, colors, size})` | seeded physics, sampled keyframes |
| `cardFlip`, `cardStack`, `centreOf`, `fit`, `css` (easing strings), `ease` (JS easings), `mulberry32` | |

## lib/render.mjs
- `renderStill({scene|html, theme, width, height, scale, transparent, out, t, quality, params})` PNG/JPEG (WebP via ffmpeg if built with libwebp).
- `renderSvg(svg, {width, out, transparent, bg})` PNG from a standalone SVG.
- `renderVideo({scene|html, theme, width, height, fps, duration, out, formats:['mp4','webm'], alpha, crf:{mp4,webm}, loop, scale, workers, bg, maxMB, params})` returns `{files, frames, ms, workers}`. mp4: H.264 yuv420p faststart CRF 23, maxrate 12M (or from `maxMB`); with `alpha` the frames are composited over `bg`. webm: VP9 CRF 32, `yuva420p` when `alpha`. mp4 needs even dimensions.
- `probe(file)`, `contactSheet(video, {n, cols, out, bg, thumbW})` (decodes VP9 alpha, composites on `bg`), `checkLoop`, `closeBrowser`, `getBrowser`, `scratch`.

## Size and budget guidance
Reference: 1080x1080 5 s mp4 about 0.35 MB; 1080x1920 6 s mp4 about 0.5 MB; 1920x1080 4 s alpha webm 0.5 to 0.7 MB. Use `--maxmb` for hard caps, `--scale 0.5` for previews, lower fps (24) for background loops.

## Performance and limits
- Opaque frames are JPEG q96, alpha frames PNG (slower). 4 parallel pages by default (`workers`, each page holds one full-size context, about 150 to 300 MB for 1080x1920); do not exceed 6.
- Reference timings (this machine): 1080x1920 30 fps 6 s loop mp4 7.5 to 12 s; 3000 px transparent still about 1.8 s including browser start; 1080x1080 5 s sting 7 s.
- One shared Chromium per process: call `closeBrowser()` at the end of scripts. Running two renders concurrently in separate processes is fine.
- `backdrop-filter` blur and large `filter: blur` are the slowest things on a frame; prefer pre-baked gradients for big layers.

## Troubleshooting
- Fonts look wrong: scenes must go through `doc()` (embeds fonts); custom `html` must include `fontCss()`.
- Transparent webm shows a black background in a player: players ignore VP9 alpha; the `alpha_mode` tag is set, check with `probe`. Browsers (Chrome/Firefox) honour it, Safari needs HEVC alpha instead.
- Loop jumps: a period does not divide the duration, or a one-shot animation is in a loop scene; run `checkLoop`.
- Ornaments in `burstFromCentre` jump: the element must be absolutely positioned in the canvas (offset chain is used to find its centre).
- `timeline` throws `x is not defined`: it was closed over a module variable; use `VP`, DOM queries and `ctx`.
- Missing star before its pop: idle loops that start later need `fill: 'forwards'` (built into `twinkle`/`floatLoop`).

## Catalogue
`branding/proof/catalog.png` shows every ornament (flat and clay), all logo mark variants, all icons and the motion list. Proof outputs: `branding/proof/` (wordmark write-on alpha webm + pink mp4, logo sting mp4/webm, 6 s loop). Lockups: `branding/lockups/`.
