# @velvet/admin-web — Velvet Pitch Admin console

Internal console for Velvet Pitch staff. Next.js 16 static export served by the NestJS backend at `/admin` (CONTRACT §7). Velvet design system, desktop-first, responsive down to tablet.

## Run

```bash
pnpm --filter @velvet/admin-web dev        # http://localhost:3001/admin/ — /v1/* is rewritten to API_DEV_ORIGIN (default http://localhost:8080; set it to http://localhost:8090 for this repo)
pnpm --filter @velvet/admin-web build      # writes out/ (static HTML, basePath /admin)
pnpm --filter @velvet/admin-web typecheck
```

Root `pnpm build` runs `tools/build-web.mjs`, which builds this app and copies `out/` to **`backend/build/web/admin/`**. The backend serves it with `@fastify/static` under `/admin/*` (SPA fallback to `admin/index.html`, optional `ADMIN_HOSTS` / `ADMIN_ALLOWED_CIDRS`).

## Config

| Key | Purpose |
|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Fixed to `/admin` in `next.config.ts` (used by `withBasePath`, `ImageWithFallback`, `EmptyState`) |
| `API_DEV_ORIGIN` | Dev-only rewrite target for `/v1/*` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google Workspace sign-in button (hidden when empty; email/password fallback shown) |
| `NEXT_PUBLIC_GOOGLE_HOSTED_DOMAIN` | Optional `hd` hint for the Google account chooser |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional client error reporting (`sendDefaultPii: false`) |

## Structure

- `src/app/(auth)` — `login/` (Google Workspace + email/password), `mfa/` (TOTP + passkey). Background `adminLoginBg` / `adminLoginBgDark`.
- `src/app/(admin)` — authenticated pages inside `AppShell` (collapsible glass rail, top bar with search, theme toggle, staff menu). Detail pages use query params: `creators/view/?id=`, `brands/view/?id=`, `campaigns/view/?id=`, `kyc/view/?id=`.
- `src/components/step-up.tsx` — `StepUpProvider` + `useStepUpGate().withStepUp(fn, opts)`. Prompts for TOTP/passkey when no step-up in the last ~5 minutes, and retries once when the API answers `STEP_UP_REQUIRED`.
- `src/components/guards.tsx` — `RequirePermission`, `Can`, `useCan`. Nav items and actions are filtered by `Me.permissions`.
- `src/lib/nav.ts` — rail groups and permission keys; `src/lib/presets.ts` — creator filter presets (localStorage).

## Pages

Overview · Reports · Creators (all filters, URL-synced via nuqs, presets, export with field picker; contact fields only with `creator.read_contact` + step-up) · Creator detail (trust breakdown + override, reveal contact with reason + step-up + countdown) · Brands (list, onboard, detail with verify/members/campaigns) · Campaigns (list, create on behalf, detail with publish/pause/close) · Campaign requests · Approvals (bulk) · Execution kanban (drag or menu) · KYC queue + secure watermarked viewer · Payouts / batches (release with step-up) / discrepancies (2× penalty preview) · Fee rules · Integrations (§9) · Roles matrix · Staff · Moderation · Audit log (hash-chain verify) · Privacy DSR · Incidents (CERT-In 6h / Board 72h) · Settings (theme, password, MFA devices).

Code contains no comments (CONTRACT §12).
