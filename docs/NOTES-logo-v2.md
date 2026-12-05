# Notes: logo v2 (V plus star)

- Source of truth: `branding/logo_vector.svg`. `Logo.icon` untouched (colour only). `render_logo_icon.py` parses both paths, white glyph, combined bbox centred at 58 percent width; `verify_logo_icon.py` adds checks for colour, star ink, 58 percent width, safe zone, monochrome star, ico sizes (100 files plus 7 checks, 0 failures).
- Favicons: `favicon.png` (32) and ico 16/32 are V only; ico 48 and every larger icon include the star. Written by a hand-built ICO writer (mixed sources).
- Colour: `--brand-logo` (web), `VelvetBrand` (Flutter, in `velvet_tokens.dart`), `--brand-logo` in plugin kits. Wordmark gradient `#D6277F` to `#8E1559` (light), `#FF7DB8` to `#FFC2DD` (dark); star `--brand-star` `#FFD76A`. Buttons, chips and backgrounds not changed. See `docs/BRAND-COLORS.md` (includes Option B).
- Web: `VelvetMark` draws V and star inline, circle fill from `--brand-logo`.
- Flutter: `VelvetMonogram` unchanged (regenerated PNGs); `VelvetWordmark` uses `VelvetBrand` gradients; web index theme-color light is `#D6277F`.
- Email wordmark text `#8E1559`; PDF and plugin console base64 re-embedded from `plugin/shared/src/logo-data.ts`; PDF wordmark gradient updated.
- Regenerated: all brand images, Android, iOS, macOS, Flutter web, both Next apps, og image, splash posters and reveal videos.
