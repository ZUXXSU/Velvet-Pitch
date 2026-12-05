# Art B notes

Illustration sets built from engine ornaments, icons and SVG clay shapes (no AI, no photos). 36 ids, each written to the Flutter, brand and admin image folders.

- Scenes: `tools/brand-art/scenes/B-empty|B-illus|B-defaults|B-covers|B-templates.mjs`, helpers in `tools/brand-art/lib/ext-B.mjs`.
- Build: `node tools/brand-art/build-B.mjs [regex]` (renders at scale 1, copies to 3 locations, writes `branding/generated/B.json`). Opaque images over 560 KB are palette-quantised by `shrink-B.py`.
- Verify: `node tools/brand-art/verify-B.mjs`; contact sheets: `node tools/brand-art/sheet-B.mjs` into `.local/brand-art/B/`.
- Logo mark and wordmark colours come from the engine tokens; template previews mirror the real layouts (minimal = grid-2, bold = split sidebar, editorial = hero + list, grid = 3-col, split = dark grid-2).
