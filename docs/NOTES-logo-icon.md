# Notes: logo icon swap

- Source: `Logo.icon` (white V on #FF40FF), untouched. Pipeline: `tools/images/render_logo_icon.py`, check: `tools/images/verify_logo_icon.py` (100 files, 0 failures).
- `generate_placeholders.py`: old monogram drawing, app icon and icon writers removed; `logo_mark()` now loads the rendered PNG, og card draws the mark above the wordmark. Splash reveal videos and posters regenerated; non-logo images untouched. Wordmark PNGs (`logo_wordmark*.png`) remain generated typography.
- Web: `VelvetMark` is an inline SVG (circle plus exact V path), no sparkle. Layout icon metadata: svg, ico, png, apple-touch, mask-icon, maskable manifest entry, theme #FF40FF.
- Flutter: `VelvetMonogram` is `Image.asset` (light/dark by brightness, gapless). `android:roundIcon` added to AndroidManifest. Android themed icon uses `ic_launcher_monochrome`.
- Email: `<img src={{logoUrl}}>` 56 px with alt fallback; `logoUrl` is built from `PUBLIC_WEB_URL` in `renderMailTemplate`. `backend/templates/email/*.html` are unreferenced by source, they expect `logoUrl` in context.
- PDF/plugin/console: `.mark` / `.monogram` use an inline base64 128 px mark.
- Prompts: logoMark, logoMarkDark, logoWordmark, logoWordmarkLight removed from IMAGE_PROMPTS.md and IMAGES.md (replaced by a supplied-by-you row). ogImage prompt kept (card backdrop, not logo-only).
- iOS reference copy of `Logo.icon` not added (skipped to avoid Xcode build risk).
