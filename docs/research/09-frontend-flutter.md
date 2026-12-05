> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 09 — Web frontend (frontend/) + Flutter client wiring

Researched 2026-11-24. npm versions from registry.npmjs.org `latest`; pub versions from pub.dev API (queried live).

## 1. Framework decision

**Next.js 16.4.x (App Router) + React 19.3.x, `output: "standalone"`.** Why:
- Next 16 (2025-10-21): Turbopack is the default bundler; `middleware.ts` renamed to `proxy.ts` (exported fn `proxy`, Node runtime); Node >= 20.9; async `params`/`searchParams` mandatory; codemod `npx @next/codemod@canary upgrade latest`. https://nextjs.org/blog/next-16 , https://nextjs.org/docs/app/guides/upgrading/version-16
- 16.1 (Dec 2025) Turbopack FS cache + bundle analyzer; 16.2 (Mar 2026) Adapters, perf; 16.3 SPA-like nav, partial prefetching; 16.4 recommends **Cache Components** (`cacheComponents: true` + `partialPrefetching`) as default for new apps. https://nextjs.org/blog/next-16-1 https://nextjs.org/blog/next-16-2 https://nextjs.org/blog/next-16-4
- Our app is ~95% authenticated, per-user dynamic data → enable `cacheComponents` but almost everything sits in `<Suspense>` dynamic holes; only marketing/legal/pricing pages benefit from `use cache`. Don't build around PPR.
- Standalone output → tiny Node image runs identically on ECS/Fargate, Azure Container Apps, Cloud Run.
- Alternatives: **TanStack Start** (@tanstack/react-start 1.169.x) is viable but smaller ecosystem for next-intl-grade i18n, and team velocity favors Next. **React Router 8.5 / Vite SPA** is a good fit for admin-only (no SSR needed), but you'd then run two frameworks. Verdict: Next for both.

### One app vs two apps
Recommendation: **one pnpm workspace, two Next apps sharing packages** — `frontend/apps/brand` (+ creator-lite route group) and `frontend/apps/admin`, both consuming `frontend/packages/ui`, `api-client`, `i18n`, `theme`.
- Admin isolation: separate domain (`admin.velvetpitch.in`), separate container/service, WAF/LB **IP allowlist or Zero-Trust (Cloudflare Access / IAP / Azure App Proxy)**, separate cookie scope (host-only `__Host-` cookies, no `Domain=` attribute), separate CSP, separate OAuth client.
- Admin JS bundle never shipped to public brand domain → no route/feature enumeration; brand app compromise (XSS) cannot ride admin session cookies.
- Backend must still enforce RBAC; frontend split is defense-in-depth, not authz.
- Cost: 2 images, 2 pipelines — trivial with Turborepo `--filter`.
- If team insists on one app: route groups `(brand)`/`(admin)` + `proxy.ts` host check rejecting `/admin/*` on brand host. Weaker (shared bundle manifest, shared CSP). Not recommended.

## 2. Recommended packages (pin exact; versions = latest on 2026-11-24)

| Concern | Package | Version |
|---|---|---|
| Framework | next / react / react-dom | 16.4.6 / 19.3.1 / 19.3.1 |
| TS | typescript | 7.0.2 (native Go compiler; if any tool breaks, fall back to 5.9/6.x) |
| CSS | tailwindcss + @tailwindcss/postcss | 4.3.5 (CSS-first `@import "tailwindcss"; @theme {...}`, no tailwind.config.js) |
| Components | shadcn CLI | 4.23.0 — Base UI default since 2026-07 (`@base-ui/react` 1.9.0); Radix still supported (`-b radix`). Choose **Base UI** for new project. https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default |
| Theme switch | next-themes | 0.4.6 (light/dark/system) + custom `data-theme` attr for 10 palettes |
| Icons | lucide-react | 1.79.0 (matches Flutter `lucide_icons_flutter`) |
| Tables | @tanstack/react-table | 9.3.1 (v9 stable 2026-08; explicit feature imports; React-Compiler safe) https://tanstack.com/blog/announcing-tanstack-table-v9 — `manualPagination/manualFiltering/manualSorting` for server-side |
| URL state | nuqs | 2.10.3 (filters/pagination in query string — shareable admin searches) |
| Charts | recharts | 3.11.1 via shadcn `chart` component (CSS var colors `--chart-1..5`) |
| Forms | react-hook-form 7.92.0 + @hookform/resolvers 7.0.9 + zod 4.6.7 | reuse zod schemas from packages/shared. TanStack Form 1.33 OK but shadcn Form/Field primitives target RHF. |
| Server state | @tanstack/react-query | 5.108.4 |
| API codegen | @hey-api/openapi-ts | 0.99.0 (pin exact, 0.x); plugins: `@hey-api/client-fetch`, `@tanstack/react-query`, `zod`. Alt: orval 8.49 if you want auto-generated MSW handlers+faker; openapi-fetch 0.17 + openapi-typescript 7.13 = minimal-typings option. |
| i18n | next-intl | 4.16.1 (`[locale]` segment, en default, hi later; integrates with proxy.ts) |
| Export | server-side in NestJS (streamed CSV / exceljs 4.4.0). Frontend just downloads via BFF route with `Content-Disposition`. Avoid SheetJS npm (stale; xlsx-republish fork). |
| Razorpay | load `https://checkout.razorpay.com/v1/checkout.js` via `next/script`; order created + signature verified server-side only. |
| Monitoring | @sentry/nextjs | 11.17.0 |
| Test | @playwright/test 1.65.1, vitest 5.1.1, @testing-library/react 16.3.3, msw 3.0.7, storybook 10.6.8 (optional, for theme matrix visual review) |

### Theming to match Flutter M3 (10 themes x light/dark)
- Generate CSS from the same token source the Flutter app uses (export Dart `ColorScheme` seeds → JSON → script emits `themes.css`). Use `@material/material-color-utilities` if you need seed→M3 tonal palettes in TS.
- `:root[data-theme="ocean"]{--primary:...}` and `:root[data-theme="ocean"].dark{...}`; Tailwind v4 `@theme inline { --color-primary: var(--primary); ... }` maps shadcn tokens → M3 roles (primary, on-primary, surface-container, outline...).
- Fonts via `next/font/google` (Inter, Plus_Jakarta_Sans, Manrope, Space_Grotesk, DM_Sans, Poppins) each exposed as CSS var; theme selects `--font-sans`. Self-hosted by next/font, no Google runtime request.

## 3. Auth (web) — BFF pattern, NestJS stays the single IdP

Do **not** adopt Better Auth / Auth.js as the identity system: it would duplicate users/sessions the NestJS backend already owns for mobile. (Auth.js now maintained by Better Auth team since 2025-09, security-fixes only; next-auth latest is still 4.x, v5 permanently beta. https://better-auth.com/blog/authjs-joins-better-auth)

Pattern:
- NestJS issues access JWT (5–15 min) + rotating refresh token (opaque, hashed in DB, family-revocation on reuse). Same endpoints serve mobile (tokens in body → flutter_secure_storage) and web BFF.
- Next server (route handlers `app/api/auth/*` + `app/api/bff/[...path]`) holds tokens in `__Host-hc_at` / `__Host-hc_rt` cookies: `HttpOnly; Secure; SameSite=Lax; Path=/` (rt `Path=/api/auth/refresh`). Browser JS never sees tokens.
- `proxy.ts`: cheap check — cookie present + `jose` 6.2.18 `jwtVerify` against backend JWKS; redirect to /login if absent/expired-unrefreshable. Real authz in NestJS guards.
- CSRF: SameSite=Lax + require custom header (`x-hc-csrf` double-submit) on mutating BFF calls; Origin check.
- Brand login: email+password, email/phone OTP, Google Sign-In (Google Identity Services ID token → POST to NestJS `/auth/google` which verifies `aud`). 
- Admin: Google Workspace OIDC (Authorization Code + PKCE, `hd` claim + server-side domain check) → NestJS mints admin session with `amr` claim; **mandatory step-up TOTP or passkey (WebAuthn via @simplewebauthn/server in NestJS, @simplewebauthn/browser in admin)**; short admin session (30 min idle, 8 h absolute); re-auth for payouts/KYC doc view.

Sequence (web):
1. Browser → POST /api/auth/login (Next) {email,pw | otp | google id_token}
2. Next → NestJS /v1/auth/... → {access, refresh, user, mfaRequired?}
3. If mfaRequired: Next sets short `__Host-hc_mfa` ticket → /mfa page → POST /api/auth/mfa → NestJS verify → tokens
4. Next sets HttpOnly cookies, returns user profile (no tokens) → client hydrates React Query `me`
5. Client calls /api/bff/* → Next attaches `Authorization: Bearer <at>` → NestJS
6. On 401: BFF calls NestJS /auth/refresh with rt (single-flight lock per session) → rotate cookies → retry once; failure → clear cookies, 401 → client redirects /login
7. Logout: POST /api/auth/logout → NestJS revokes refresh family → clear cookies
Server Components fetch NestJS directly with cookie-derived token (`cookies()` → server-only fetch wrapper).

KYC doc viewer: NestJS issues short-lived (60 s) S3/Blob/GCS signed URL per view, audit-logged; render in sandboxed viewer (`<iframe sandbox>` for PDF, `<img>` for images), `Cache-Control: no-store`, watermark with admin email.

## 4. Testing
- Vitest 5 + Testing Library + jsdom/happy-dom for components/hooks; MSW 3 handlers (generated by orval or hand-written from hey-api types) shared by Vitest, Storybook and `NEXT_PUBLIC_API_MOCKING=1` dev mode.
- Playwright 1.65: e2e per app, `storageState` per role (brand-owner, brand-viewer, admin-support, admin-finance), theme x mode visual snapshots on key screens, axe via @axe-core/playwright.
- Storybook 10 optional (Vite builder, `@storybook/nextjs-vite`).

## 5. Folder tree
```
frontend/
  apps/
    brand/                     # brand.velvetpitch.in (+ creator lite)
      src/app/[locale]/
        (auth)/login, signup, otp, mfa
        (brand)/dashboard, campaigns/[id]/{applicants,reports}, campaigns/new (wizard), team, billing, settings
        (creator)/c/...        # creator web lite (later)
      src/app/api/auth/[...]/route.ts   src/app/api/bff/[...path]/route.ts
      src/proxy.ts  next.config.ts  Dockerfile
    admin/                     # admin.velvetpitch.in (allowlisted)
      src/app/[locale]/(auth)/sso, mfa
      src/app/[locale]/(console)/creators, campaigns, approvals, kyc/[id], payouts/batches, audit
      src/app/api/{auth,bff}/...  src/proxy.ts  Dockerfile
  packages/
    ui/          # shadcn (Base UI) components, data-table, charts, theme provider
    theme/       # themes.css (10 x light/dark), fonts, token generator script
    api-client/  # hey-api generated SDK + react-query options (from backend openapi.json)
    auth/        # BFF cookie helpers, refresh single-flight, jose verify
    i18n/        # messages/en.json, hi.json, next-intl config
    config/      # eslint, tsconfig, vitest, playwright presets
  e2e/           # Playwright (or per app)
```
Shared zod lives in root `packages/shared`; frontend imports it directly.

## 6. Flutter client wiring (existing Flutter 3.38 app)

**Key finding:** most current releases now require Flutter >= 3.44 / Dart 3.12 (go_router 18, firebase_* latest, sentry_flutter 10, riverpod 3.5, freezed 4, app_links 7). Either pin the 3.38-compatible versions below, or upgrade Flutter to 3.44 first (recommended before adding deps).

| Package | Latest | Max for Flutter 3.38 / Dart 3.10 |
|---|---|---|
| dio | 5.11.1 | 5.11.1 |
| retrofit / retrofit_generator | 4.10.0 / 10.3.3 | same |
| flutter_riverpod | 3.5.0 | 3.3.2 |
| riverpod_annotation / riverpod_generator | 4.0.8 / 4.0.10 | 4.0.3 / 4.0.4 (optional) |
| go_router | 18.1.4 | 17.5.0 |
| flutter_secure_storage | 11.2.0 | 11.2.0 |
| freezed / freezed_annotation | 4.0.3 / 3.1.0 | 3.2.5 / 3.1.0 |
| json_serializable / json_annotation | 6.15.2 / 4.12.0 | 6.14.1 / 4.12.0 |
| build_runner | 2.17.1 | 2.15.1 |
| razorpay_flutter | 1.4.7 | 1.4.7 |
| firebase_core / firebase_messaging | 5.2.0 / 17.1.0 | 5.1.0 / 17.0.1 |
| firebase_crashlytics | 6.1.0 | 6.0.1 |
| sentry_flutter | 10.6.0 | 9.30.2 |
| image_picker / file_picker | 1.2.4 / 13.4.1 | 1.2.3 / 13.4.1 |
| url_launcher / share_plus | 6.3.3 / 13.3.1 | 6.3.2 / 13.3.1 |
| app_links | 7.2.2 | 6.4.1 (go_router handles most deep links itself) |
| flutter_dotenv | 6.0.2 | skip |

Minimal set: dio, retrofit(+generator), flutter_riverpod, go_router, flutter_secure_storage, freezed + json_serializable + build_runner, razorpay_flutter, firebase_core + firebase_messaging, image_picker, file_picker, url_launcher, share_plus, ONE of sentry_flutter (recommended: also covers web backend correlation) or firebase_crashlytics.
- Codegen: hand-written retrofit interfaces + freezed models (readable, incremental) over openapi-generator dart-dio (verbose, built_value). Revisit generator if API > ~80 endpoints.
- Config: `--dart-define-from-file=env/dev.json` (compile-time, no asset leak) instead of flutter_dotenv (ships .env as a readable asset). Never put secrets in either.
- Riverpod 3 is worth it here (async caching, retry, offline pause) — use plain `Notifier/AsyncNotifier`, codegen optional.

### Migration from singleton MockRepo (Map<String,dynamic>)
1. Define abstract repositories per domain (`AuthRepository`, `CampaignRepository`, ...) returning typed freezed models; keep method names matching MockRepo.
2. Write freezed models from OpenAPI schemas; add `fromJson` adapters so MockRepo's maps become `Campaign.fromJson(map)` — MockRepo becomes `MockCampaignRepository implements CampaignRepository` (no UI change yet).
3. Add `ApiClient` (dio + interceptors: auth header, refresh-on-401 with queued lock via `QueuedInterceptorsWrapper`, logging in debug, `Accept-Language`) and retrofit services; `HttpCampaignRepository` maps DTO → model.
4. Riverpod providers: `final campaignRepoProvider = Provider<CampaignRepository>((ref) => Env.useMock ? MockCampaignRepository() : HttpCampaignRepository(ref.watch(apiProvider)));` where `Env.useMock = bool.fromEnvironment('USE_MOCK')` — keeps mock toggle (also overridable in tests via `ProviderScope(overrides:)`).
5. Migrate screens one feature at a time from `MockRepo.instance.x()` to `ref.watch(...)`; delete singleton last.
6. Tokens: flutter_secure_storage (Keychain / EncryptedSharedPreferences); refresh token rotation same as web.
7. go_router with `redirect` on auth state (Riverpod listenable), routes `/campaign/:id` + Android App Links / iOS Universal Links (`assetlinks.json`, `apple-app-site-association` served by brand web app at /.well-known).
8. FCM token registration endpoint in NestJS; Razorpay: server creates order → `razorpay_flutter` open → send payment_id/signature to backend to verify.

## Sources
- https://nextjs.org/blog/next-16 ; https://nextjs.org/docs/app/guides/upgrading/version-16 ; https://nextjs.org/blog/next-16-1 ; https://nextjs.org/blog/next-16-2 ; https://nextjs.org/blog/next-16-4
- https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default ; https://ui.shadcn.com/docs/changelog/2026-01-base-ui
- https://tanstack.com/blog/announcing-tanstack-table-v9
- https://better-auth.com/blog/authjs-joins-better-auth ; https://github.com/nextauthjs/next-auth/discussions/13252
- https://riverpod.dev/docs/whats_new ; https://pub.dev/packages/go_router
- npm registry / pub.dev API (live version queries 2026-11-24)
