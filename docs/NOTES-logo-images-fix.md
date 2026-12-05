# Logo and images fix

## Findings (before)
- Header Logo overflowed at 390px: wordmark (nowrap, line-height 1) had no shrink or narrow-screen mode.
- Round mark: V at 0.74 of the circle with no overflow clip; swash and sparkle poked out.
- Wordmark used background-clip:text on a line-height:1 inline span; swashes and descenders clipped by the background box.
- logo_mark circle filled 92% of the canvas (4% margin, dark glow touched the edge); wordmark margins uneven (112/53 px).
- Anonymous visitors on the landing, signup, forgot, reset, mfa and invite pages were bounced to login with a "session expired" banner (AuthProvider treated the /me 401 as expiry).
- Single-column grids (`grid gap-6 xl:grid-cols-...`) overflowed horizontally at 390px (applicant detail cards clipped at the right edge).
- Brand shell avatar used the brand-logo kind for a person; Avatar had no initials, EmptyState used object-cover, ImageWithFallback had no contain/position or double-failure handling.
- Before screenshots were not kept: the first rebuild ran before capture. Evidence is the report plus the after set.

## Changes
- `logo.tsx`: mark has overflow-hidden, V at 0.52 centred via flex, smaller sparkle; wordmark has padding box, line-height 1.35, `min-w-0`, responsive font, `compact` prop (hidden below 380px). `text-gradient-brand` is inline-block with padding, negative margin and `box-decoration-break: clone`.
- All Logo call sites use `compact` where a header shares space; headers use `min-w-0 shrink` and `shrink-0` on action groups; admin rail wordmark line-height fixed.
- `Avatar`: aspect-square, initials layer, object-top for faces, brand uses object-contain with 12% padding. `ImageWithFallback`: `fit`, `position`, hides itself if the fallback also fails. `MediaCard` passes fit/position. `EmptyState`: object-contain, width/height.
- 39 grids got `grid-cols-1`.
- Icons metadata with sized favicon/192/512/apple-touch for both apps; `images.remotePatterns` in both next configs.
- `tools/images/generate_placeholders.py --brand-only` regenerates only logos and icons: circle at 84% (8% margin), dark glow inside the canvas, wordmark re-fit with 7% padding. Written to Flutter assets, both web public dirs, favicon, icon-192/512, apple-touch.
- `AuthProvider` gains `publicPaths`; brand and admin pass their anonymous routes.
- `tools/shots/shoot.mjs`: logs in (admin with TOTP), discovers real ids, screenshots every route at 320/390/768/1280 in light and dark (env: TAG, APP, WIDTHS, THEMES, HEADER_ONLY).

## After
Screenshots in `.local/shots/after` (brand 22 routes, admin 32; kyc view and overview not captured). No clipped logo at any width or theme reviewed.

## Known remaining (not logo)
- At 320px a few admin controls still clip (settings Appearance segmented control, MFA row, campaign view action buttons).
- Admin brand detail title truncates to "Br..." at 390px.
