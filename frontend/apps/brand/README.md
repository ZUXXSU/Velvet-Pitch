# @velvet/brand-web

Brand web app for Velvet Pitch. It is a Next.js 16 **static export** (CONTRACT §7) that the NestJS backend serves. There is no Next server, no BFF and no middleware.

## Build output

`pnpm build` (the root turbo pipeline, `tools/build-web.mjs`) runs `next build` here and copies `out/` to **`backend/build/web/brand`**. The backend serves it with `@fastify/static`, falling back to `index.html` / `404.html`. The backend also sets the CSP and security headers.

The CSP must allow:
- `script-src`: `https://checkout.razorpay.com`, `https://sdk.cashfree.com`, `https://accounts.google.com/gsi/client`, plus the inline next-themes / Next bootstrap scripts (by hash or nonce).
- `frame-src`: `https://api.razorpay.com`, `https://checkout.razorpay.com`, `https://sdk.cashfree.com`, `https://*.cashfree.com`, `https://accounts.google.com`.
- `connect-src`: `'self'`, the storage upload origin (presigned PUT), `https://lumberjack.razorpay.com`, `https://*.cashfree.com`, and Sentry ingest if enabled.
- `img-src`: `'self' data: blob:`, `CDN_URL`, and social avatar hosts.

## Develop

```bash
pnpm install
cp .env.example .env.local
pnpm --filter @velvet/backend dev
pnpm --filter @velvet/brand-web dev
```

In development only, `next.config.ts` rewrites `/v1/*` to `API_DEV_ORIGIN`, so the browser stays same-origin and the backend's `__Host-` cookies work on `localhost`.

## Architecture

- **Auth**: `@velvet/web-auth`. It calls `/v1/auth/*` with `X-Client: web`, and the backend sets the httpOnly cookies `__Host-velvet_at` / `__Host-velvet_rt`. Every request uses `credentials: 'include'` and mutations send `X-CSRF: 1`. On a 401 the client makes one `POST /v1/auth/refresh` under a shared lock and retries. `RequireAuth` in `app/(brand)/layout.tsx` protects all brand routes.
- **Data**: `@velvet/api-client` (TanStack Query hooks, base `/v1`).
- **UI**: `@velvet/ui` + `@velvet/theme`, the Velvet design system (CONTRACT §6). Light/dark theming (no system option, default light) uses next-themes with the `class` strategy.
- **i18n**: `@velvet/i18n` (next-intl, client-side). The locale comes from localStorage or the `velvet_locale` cookie (`en`, with a partial `hi` stub).
- **Routes**: detail pages use query params (`/campaigns/view/?id=…`, `/applicants/view/?id=…`). List filters live in the URL via nuqs.
- **Payments**: `usePaymentCheckout` opens Razorpay `checkout.js` or the Cashfree JS v3 modal, based on what `POST /v1/brand/invoices/:id/pay` returns (CONTRACT §9).

## Routes

| Path | Purpose |
|---|---|
| `/` | Landing |
| `/login/`, `/signup/`, `/verify-otp/`, `/mfa/`, `/forgot/`, `/reset/?token=`, `/invite/accept/?token=` | Auth |
| `/dashboard/` | KPIs, weekly reach, live campaigns |
| `/campaigns/`, `/campaigns/new/`, `/campaigns/view/?id=&tab=` | Campaigns, 6-step wizard, detail (applicants, posts, delegation, export) |
| `/applicants/`, `/applicants/view/?id=` | All applicants, creator profile (contact always protected) |
| `/reports/`, `/team/`, `/billing/`, `/settings/`, `/notifications/` | Workspace |
| `/legal/terms/`, `/legal/privacy/` | Legal |

## Scripts

`dev`, `build`, `lint` (`eslint .`), `typecheck` (`tsc --noEmit`).
