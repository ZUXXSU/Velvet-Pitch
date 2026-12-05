> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# Velvet Pitch: templates and plugin UI notes

## PDFs (backend/templates/pdf)
- `_base.css` now carries Velvet tokens plus base64 `@font-face` for Great Vibes, Fraunces (roman and italic) and Figtree. The renderer injects it via `{{{baseCss}}}` and blocks non-http requests, so inlining is what makes fonts load. Rebuild by re-embedding fonts from `backend/templates/fonts/` if the CSS changes.
- Every template starts with a `.wmbar` (gradient V monogram + Great Vibes "Velvet Pitch" gradient wordmark + sparkle row). Footer gets a sparkle/heart divider. Google Fonts links removed.
- Portfolio variants: min (airy white-pink), bold (gradient side panel), dark (velvet dark), edito (italic Fraunces, framed hero), soft (gold glow, pearl stats).
- Verified with playwright-core and system Chrome: invoice, rate-card, portfolio bold and dark rendered to PDF, Great Vibes loaded.

## Email
- `src/infra/cloud/mail/templates.ts`: layout header uses `{{appName}}` in the cursive stack (`'Great Vibes','Snell Roundhand','Apple Chancery',cursive`) with a solid #D6277F monogram cell; footer carries the wordmark; `cta` helper is a bulletproof table button with `bgcolor="#D6277F"` plus gradient. Template keys and data fields unchanged.
- `templates/email/privacy-*.html`: same header, Velvet colours, gradient buttons.

## Plugin UI
- `plugin/shared/src/ui.ts`: `blushCss` renamed `velvetCss`; Velvet tokens light and dark, gradient buttons, pearl pills, wordmark header "Velvet Pitch · service". Great Vibes subset (Latin, woff) embedded as data URI. Full font copied to `plugin/shared/fonts/GreatVibes-Regular.ttf`.
- `plugin/console/public`: Velvet tokens, wordmark "Velvet Pitch · Local Console", font served at `/assets/fonts/GreatVibes.woff` (`.woff/.woff2/.ttf` types added in `console/src/server.ts`).
- `plugin/social/public/admin.css`: prepends Velvet tokens (`[data-theme="dark"]`) and font served at `/__admin/ui/GreatVibes.woff`.
- Not restyled (src-owned): `payments/src/web/blush.ts` and `social/src/pages/blush.ts` still hold Blush tokens for their emulated third-party pages.

## Known unrelated test failures
- `tests/cloud.test.ts` and `cloud/forwarder/src/index.ts` use the header `X-Velvet Pitch-Source` (invalid name from a global rename; should be `X-Velvet-Source`).
- `tests/push.test.ts` strict-mode test fails with `invalid_grant: account not found`.
