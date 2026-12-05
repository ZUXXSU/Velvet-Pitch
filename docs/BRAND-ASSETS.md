# Brand assets

The logo glyph is `branding/logo_vector.svg` (source of truth: cursive V plus four-point star, two paths). `Logo.icon` is kept untouched as the original reference only. Colours come from `branding/logo_colors.json`: flat `#D6277F` disc, white V, gold `#FFD76A` star (see `docs/BRAND-COLORS.md`). `tools/images/render_logo_icon.py` reads that file. The wordmark "Velvet Pitch" stays Great Vibes typography (CONTRACT §14). No image prompt exists for any logo asset.

## Regenerate everything

```
python3 tools/images/render_logo_icon.py
python3 tools/images/verify_logo_icon.py
```

The renderer reads `Logo.icon/icon.json` (background colour) and both paths of `branding/logo_vector.svg`, recolours them white, centres V and star as one glyph at about 58 percent width (adaptive foreground inside the 66 percent safe zone, monochrome layer includes the star) and writes every file below. Tiny favicons (16 and 32 px, `favicon.png`, ico entries 16/32) are V only because the star turns to noise; ico 48 px and larger use V plus star. It also rebuilds `og_image.png` through `tools/images/generate_placeholders.py`. After a logo change also run `python3 tools/videos/generate_placeholder_videos.py splashLogoReveal splashLogoRevealDark` and `node tools/build-web.mjs`.

## Generated files

- Brand images (3 folders: `velvet_pitch_app/assets/images/brand/`, `frontend/apps/brand/public/images/brand/`, `frontend/apps/admin/public/images/brand/`): `logo_mark.png`, `logo_mark_dark.png`, `logo_v.png`, `logo_v.svg`, `logo_mark.svg`, `app_icon_1024.png`, `app_icon_foreground_1024.png`, `app_icon_background_1024.png`, `app_icon_monochrome_1024.png`, `og_image.png`.
- Android: `velvet_pitch_app/android/app/src/main/res/mipmap-{mdpi..xxxhdpi}/ic_launcher{,_round,_foreground,_background,_monochrome}.png` and `mipmap-anydpi-v26/ic_launcher{,_round}.xml`.
- iOS: `velvet_pitch_app/ios/Runner/Assets.xcassets/AppIcon.appiconset/` (all sizes plus `Contents.json`, opaque).
- macOS: `velvet_pitch_app/macos/Runner/Assets.xcassets/AppIcon.appiconset/app_icon_{16..1024}.png`.
- Flutter web: `velvet_pitch_app/web/favicon.png`, `web/icons/Icon-{192,512,maskable-192,maskable-512}.png`, `web/manifest.json` theme colour.
- Next apps (`frontend/apps/{brand,admin}/public/`): `favicon.ico` (16/32/48), `favicon.png`, `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `safari-pinned-tab.svg`.
- Plugin UI data URI: `plugin/shared/src/logo-data.ts` (128 px mark).

Hand-edited consumers: `frontend/packages/ui/src/components/logo.tsx` (inline SVG of the V and star paths, circle from `--brand-logo`), `velvet_pitch_app/lib/shared/widgets/velvet/ornaments.dart` (`VelvetMonogram`), the two Next `layout.tsx` and `manifest.ts`, `backend/src/infra/cloud/mail/templates.ts` and `backend/templates/email/*.html` (img from `PUBLIC_WEB_URL/images/brand/logo_mark.png`), `backend/templates/pdf/_base.css` and `plugin/console/public/app.css` (inline base64).

## Swap in a new Logo.icon

1. Replace `branding/logo_vector.svg` (two black paths, star first, V second; keep `Logo.icon/icon.json` for the colour).
2. Run the commands above.
3. If the glyph path changed, update `V_PATH`, `STAR_PATH` and the viewBox/circle from `logo_mark.svg` in `logo.tsx`, and the base64 in `_base.css` and `plugin/console/public/app.css` (copy from `plugin/shared/src/logo-data.ts`).

Colours and contrast: `docs/BRAND-COLORS.md`.

## Fonts

Great Vibes (OFL) is the brand script, a stand-in for Pristacy (commercial). `GreatVibes-Regular.ttf` and `OFL-GreatVibes.txt` are identical in six places: `velvet_pitch_app/assets/fonts/`, `frontend/apps/brand/public/fonts/`, `frontend/apps/admin/public/fonts/`, `frontend/packages/theme/fonts/`, `tools/fonts/` and `backend/templates/fonts/`. To use Pristacy after buying a licence, replace the TTF in all six folders under the same file name (or change the family in `lib/shared/theme/brand_font.dart` and the `--font-brand` CSS variable), then re-run `python3 tools/images/render_logo_icon.py` and `python3 tools/images/generate_placeholders.py` only if wordmark images should change.

## Counts and checks

Per location: 69 image files (62 referenced by `AppImages` / `images`, plus 7 generator sources: `brand/app_icon_1024.png`, `app_icon_background_1024.png`, `app_icon_foreground_1024.png`, `app_icon_monochrome_1024.png`, `logo_mark.svg`, `logo_v.png`, `logo_v.svg`), 24 video files (12 slots, mp4 + webm). The 7 sources are the listed orphans; they are kept. Verify everything with `python3 tools/assets/check_assets.py` (ids, sizes, checksums, Dart/TS sync, pubspec coverage, budgets).
