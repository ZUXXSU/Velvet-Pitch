# Web: VelvetLoader and title audit

The splash screen exists only in the Flutter app. The web apps open straight to the page.

## VelvetLoader
- `frontend/packages/ui/src/components/velvet-loader.tsx`: looping mark (disc, V stroke-draw, star twinkle). Keyframes `vl-*` in `frontend/packages/theme/src/velvet.css`; `prefers-reduced-motion` shows the static mark.
- Replaces full-page spinners: `PageLoading` in brand `app-shell.tsx` and admin `components/guards.tsx`, and the KYC view loading state. The small inline `Spinner` stays in buttons.
- `V_PATH` and `STAR_PATH` are now exported from `logo.tsx`.

## Titles
- Product name is "Velvet Pitch" everywhere; grep found no inconsistent casing (only identifiers such as `velvetpitch://` and `velvet-pitch-my-data.json`, kept).
- Added a server `layout.tsx` with `metadata.title` to 48 route folders so every page gets "Page · Velvet Pitch" (brand) or "Page · Velvet Pitch Admin" (admin) through the root title templates.
- Brand root: added OG `siteName`, twitter card, `appleWebApp.title`. Admin root: `appleWebApp.title`.
- Manifests, footer copyright and legal titles were already correct.
