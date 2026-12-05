# Brand colours: audit and decision

## Logo colours (final decision)

Single source of truth: `branding/logo_colors.json`. Geometry: `branding/logo_vector.svg`. `Logo.icon` is the user's original reference and is never edited.

| Part | Colour | Token |
|---|---|---|
| Background / disc (flat, no gradient) | `#D6277F` Velvet Rose | web `--brand-logo`, Flutter `VelvetBrand.logo` |
| V glyph | `#FFFFFF` | `VelvetBrand.logoOn` |
| Star | `#FFD76A` warm gold | web `--brand-star`, Flutter `VelvetBrand.star` |
| Wordmark light | `#D6277F` to `#8E1559` | `--brand-from` / `--brand-to` |
| Wordmark dark | `#FF7DB8` to `#FFC2DD` | `--brand-from` / `--brand-to` |
| Dark mark | disc `#D6277F`, ring `#FF8DC2`, on `#2B0E24` | |
| Monochrome / pinned tab | `#000000` | |
| Theme colour | `#D6277F` | manifests, meta theme-color |

| Pair | Ratio | Result |
|---|---|---|
| White V on `#D6277F` | 4.71 | passes AA |
| Star `#FFD76A` on `#D6277F` | 3.41 | passes 3:1 graphics |
| Rejected: white on `#FF40FF` (Logo.icon) | 2.83 | fails |
| Rejected: `#FFFB00` on `#FF40FF` (Logo.icon) | 2.56 | fails |

Why: the Logo.icon magenta `#FF40FF` and yellow `#FFFB00` gave only 2.83:1 and 2.56:1 and clashed with the UI pink (primary `#D6277F`, accent `#FF4D9D`). Velvet Rose is the UI primary-to colour, so the mark now matches buttons and chips. `tools/images/verify_logo_icon.py` asserts the pixels and both ratios.

## Earlier audit (superseded rows kept for the UI pairs)

Below, `#FF40FF` rows describe the rejected Logo.icon magenta.

## Contrast table

| Pair | Ratio | Result |
|---|---|---|
| White glyph on `#FF40FF` (logo) | 2.83 | below 3:1 UI minimum, fails text AA |
| Black on `#FF40FF` | 7.43 | passes (used by monochrome layer only on neutral bg) |
| `#FF40FF` on white | 2.83 | fails 3:1 |
| `#FF40FF` on `#FFF8FB` (light card) | 2.70 | fails 3:1 |
| `#FF40FF` on `#FFDDEB` (bg mid) | 2.26 | fails |
| `#FF40FF` on `#FFB3D1` (bg top) | 1.70 | fails |
| `#FF40FF` on `#1B0D26` (dark bg) | 6.56 | passes |
| `#FF40FF` on `#2B0E24` (dark top) | 6.24 | passes |
| White on `#D6277F` (primary) | 4.71 | passes AA |
| White on `#FF4D9D` (primary-from) | 3.09 | UI/large only |
| `#D6277F` on `#FFF8FB` | 4.50 | passes AA text (borderline) |
| `#FF4D9D` on `#FFF8FB` | 2.95 | fails 3:1 |
| `#B81D69` (accent-text) on `#FFF8FB` | 5.87 | passes |
| Old wordmark `#A3125F` on `#FFF8FB` | 7.15 | passes |
| Old wordmark end `#E01A7F` on `#FFF8FB` | 4.34 | large text only |
| New wordmark end `#A818A8` on `#FFF8FB` | 5.97 | passes AA |
| `#A818A8` on `#FFFFFF` / `#FFDDEB` / `#FFB3D1` | 6.25 / 5.00 / 3.75 | passes 3:1 everywhere |
| New dark wordmark end `#FFA6FF` on `#1B0D26` / `#2B0E24` / `#3A2040` | 10.73 / 10.20 / 8.32 | passes |

The white V on `#FF40FF` is 2.83:1. That is below the 3:1 UI threshold by a small margin. The glyph is large and decorative, and the logo colour was requested exactly, so it is kept. If strict 3:1 is wanted, `#F230F2` (white 3.2:1) is the nearest magenta that passes; this is a user decision.

## Every place colours are used

| Place | Colour(s) | Status |
|---|---|---|
| `Logo.icon/icon.json` | bg `#FF40FF`, glyph white | untouched original |
| Rendered marks, app icons, adaptive layers, favicons, apple-touch, maskable | bg `#FF40FF`, glyph white (monochrome layer black) | regenerated from `branding/logo_vector.svg` |
| `logo.tsx` VelvetMark | circle `var(--brand-logo, #FF40FF)`, paths `#FFFFFF` | token driven |
| `velvet.css` | `--brand-logo #ff40ff`; `--brand-from #ff40ff`, `--brand-to #a818a8` (light); `#ff40ff` to `#ffa6ff` (dark) | changed |
| `velvet.css` UI | `--primary #d6277f`, `--primary-from #ff4d9d`, `--primary-to #d6277f`, `--accent #ff4d9d`, `--accent-text #b81d69` | unchanged |
| Flutter `VelvetBrand` | `logo #FF40FF`, wordmark light `FF40FF to A818A8`, dark `FF40FF to FFA6FF` | added |
| Flutter theme_catalog | seed/accent `#FF4D9D`, primary `#D6277F`, gradient `#FF4D9D to #D6277F` | unchanged |
| Next manifests (brand, admin) | `theme_color #FF40FF`, `background_color #FFDDEB` | consistent |
| Next layouts | mask-icon `#FF40FF`; viewport themeColor `#FFB3D1` light / `#2B0E24` dark | mask-icon logo colour; viewport kept (page background tint) |
| Flutter web manifest | `theme_color #FF40FF`, bg `#FFDDEB` | consistent |
| Flutter web index.html | theme-color light `#FF40FF` (was `#D6277F`), dark `#1B0D26`; boot gradient `#FFB3D1 to #EFE2FF` | light changed |
| OG image | card on pink gradient, mark `#FF40FF`, wordmark gradient from generator | mark regenerated |
| Splash posters and reveal videos | pink gradient bg, mark `#FF40FF` | regenerated |
| Email shell (`templates.ts`, `templates/email/*.html`) | logo `#FF40FF` image; wordmark text `#A818A8` (was `#D6277F`); buttons `#D6277F`; page `#FFDDEB` | wordmark changed |
| PDF `_base.css` | `.mark` base64 new logo; `.wordmark` gradient `#FF40FF to #A818A8`; primary `#D6277F` | changed |
| Plugin kits (`shared/ui.ts`, console `app.css`, payments `velvet.ts`, social `velvet.ts`) | `--brand-logo #FF40FF`; `--wm` light `#FF40FF to #A818A8`, dark `#FF40FF to #FFA6FF`; primary unchanged | changed |

## Wordmark gradient

Starts at the logo magenta `#FF40FF` and ends at `#A818A8`. The start colour alone is 2.70:1 on the light card, so the first letter is the weakest part; the cursive strokes are large and the gradient reaches 3:1 within the first word. On the `#FFB3D1` page background the start is 1.7:1, so a wordmark placed directly on the page top gradient is soft at its left edge. Dark mode uses `#FF40FF` to `#FFA6FF`, always at least 6.2:1.

## Recommendation

Keep Option A (current): logo and wordmark in magenta, UI in pink. It ships the requested logo unchanged and does not disturb tested UI contrast. If the family mismatch bothers you, choose Option B.

## Option B: shift the primary palette to the logo magenta family (not applied)

Proposed tokens (light):

| Token | Now | Option B |
|---|---|---|
| `--primary-from` / `--accent` | `#ff4d9d` | `#ff40ff` |
| `--primary-to` / `--primary` | `#d6277f` | `#b81db8` (white 5.38:1) |
| `--accent-text` | `#b81d69` | `#a818a8` (5.97 on card) |
| `--accent-soft` | `#ffd9ea` | `#ffd9ff` |
| `--chip` | `#ffd0e4` | `#ffd0ff` |
| `--bg-top / mid / bottom` | `#ffb3d1 / #ffddeb / #efe2ff` | `#ffb8ff / #ffe0ff / #efe2ff` |

Dark: `--primary #ff8cff` (9.2:1 on `#1B0D26`), `--accent-soft #5a2660`, on-primary `#2b0a20`.

Pairs needing a darker text variant for AA: `#ff40ff` as text on any light surface (2.7:1 or lower) must use `#a818a8`; white text on gradient start `#ff40ff` (2.83) needs `--on-primary` dark `#2b0f20` (6.23) or the button gradient must start at `#e030e0`; chart colours and glitter/shadow rgba values (`255,77,157`) retune to `255,64,255`. Effort: about 1 day. CSS tokens in `velvet.css`, Flutter `theme_catalog.dart` (seed, primary, tertiary, gradients, hero), plugin kits (`ui.ts`, `app.css`, payments and social `velvet.ts`), email and PDF constants, then regenerate the placeholder photo prompts and re-run contrast tests and screenshots. Not applied.
