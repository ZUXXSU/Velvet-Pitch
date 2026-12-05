# Logo colours fix

## What was wrong
Artwork used a white star and a gradient disc. Logo.icon (magenta `#FF40FF`, yellow star `#FFFB00`) was then taken as truth, but gives 2.83:1 (V) and 2.56:1 (star) and clashes with the UI pink.

## Decision
`branding/logo_colors.json`: flat `#D6277F`, white V, gold star `#FFD76A`, wordmark gradients, dark ring `#FF8DC2`, theme colour `#D6277F`. V 4.71:1, star 3.41:1. Logo.icon untouched.

## What changed
- `tools/images/render_logo_icon.py` reads colours from the JSON, fails loudly if missing; star is coloured in every mark at 48px and above, V only at 32px and below.
- `tools/images/verify_logo_icon.py` asserts flat disc (+-2), white V, star (+-4), V >= 4.5:1, star >= 3:1.
- Web: `--brand-logo`, `--brand-star`, `--brand-from/to`, VelvetMark, VelvetLoader star, manifests, themeColor, mask-icon.
- Flutter: `VelvetBrand.logo/star`, wordmark gradients, splash star pop and flash, halo and underline colours; web manifest and theme-color.
- Email templates, PDF `_base.css` (128px mark re-embedded), plugin kits, console CSS, `plugin/shared/src/logo-data.ts`.

## Regenerated
All brand PNG/SVG in Flutter assets and both Next apps, Android mipmaps, iOS/macOS icon sets, Flutter web icons, favicons, og_image.
