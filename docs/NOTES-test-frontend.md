# Frontend test + fix notes

## Results
- tsc --noEmit: packages/ui 7 -> 0, apps/brand 9 -> 0, apps/admin 8 -> 0 (api-client, web-auth, theme, i18n, config clean).
- ESLint: 0 errors in brand, admin, ui, api-client, web-auth (warnings only: 13 brand, 32 admin; React Compiler advisories and img elements).
- next build (static export): brand 22 routes, admin 32 routes, both produce out/. tools/build-web.mjs works unchanged and copies to backend/build/web/{brand,admin}.
- vitest: api-client 20, web-auth 17, ui 22 = 59 passed, 0 failed.
- Static serving check (node server mimicking brand at /, admin at /admin, 308 to trailing slash): 54 index.html routes, 54 x HTTP 200. Every page.tsx has an index.html (brand 21, admin 31, plus 404 and _not-found each). No unprefixed /_next refs in admin HTML; all /admin/_next asset links on /admin/overview/ return 200. Image paths use withBasePath at runtime; all /images/** constants exist in both public dirs.
- Backend was not up on 8090 during the run, so no live API calls were verified.
- Contract: no creator email/phone/whatsapp read in brand sources (only brand team member emails and Velvet Pitch grievance officer email). Admin may show them (reveal flow), so the no-restricted-syntax rule is off in apps/admin only.
- ZERO comments rule: grep found no comments in frontend sources or new files.

## Fixes
- packages/ui data-table: TanStack Table v9 API (features option, columnVisibilityFeature for getVisibleCells, `T extends RowData`, explicit useTable generics; _rowModels removed).
- packages/ui: added @types/node (asset.ts uses process.env).
- @sentry/nextjs 11: withSentryConfig imported from '@sentry/nextjs/config'; removed sendDefaultPii (not in types; default is off).
- apps/brand export-sheet: filters typed and undefined values stripped before the ExportRequest.
- ESLint: react-hooks/set-state-in-effect and react-hooks/purity set to warn in packages/config/eslint/next.js (new React Compiler rules, existing patterns are valid); empty catch blocks in api-client auth.ts and web-auth storage.ts now return; admin disables the creator-contact rule.
- Added vitest + jsdom + Testing Library to api-client, web-auth, ui with "test" scripts and configs.

## Needs backend
- Static host must redirect /admin to /admin/ and any route without trailing slash to its slash form (trailingSlash: true), and serve <route>/index.html. Check backend/build/web serving for /admin, /login, /applicants/view, /admin/creators/view.
- Frontends dev rewrite default is http://localhost:8080; set API_DEV_ORIGIN=http://localhost:8090 locally.

## Velvet Pitch rebrand pass (CONTRACT section 14)
- Theme: blush.css renamed velvet.css with exact section 14 light and dark tokens (plus --ink, --gold, --primary-from/to, --accent-text); data-theme="velvet" on html; utilities bg-gradient-primary (gloss highlight + pink glow), pearl, glitter, font-brand, text-gradient-brand, pink to lavender chart gradients. tokens.ts exports velvet palette. Font switch documented in packages/theme/README.md.
- Fonts via next/font: Figtree, Fraunces (google), Great Vibes (local, --font-brand). Cursive used only in VelvetLogo, landing brand title, auth brand title, admin shell title.
- UI: new VelvetLogo/VelvetMark (gradient circle, cursive V, sparkle), ornaments (Sparkle, HeartOrnament, SparkleDivider, GlitterField, PremiumCrown), gradient buttons and active chips, pearl status chips, premium avatar ring (pink to gold), charts gradients, SectionTitle sparkle, empty-state hearts.
- Apps: landing rebuilt with brand title, glitter, ornaments and dividers; manifest.ts for both apps; titles and OG meta say Velvet Pitch.
- Accessibility: new token accent-text (light #B81D69) because #FF4D9D on white is 2.95:1; all text-accent usages moved to text-accent-text.
- Results: tsc clean in all 7 packages/apps; eslint 0 errors; vitest 110 passed (theme 47 contrast, api-client 20, web-auth 17, ui 26); both next builds pass; build-web copies to backend/build/web; against the live backend on 8090 all 54 routes return 200, /admin redirects 301 to /admin/, all _next assets and the Great Vibes font load 200, protected API call returns 401 and bad login returns the INVALID_CREDENTIALS envelope.
