# Velvet Pitch — Architecture Decision Records

Each record gives the context, the decision and its consequences. The sources are [PLAN.md](PLAN.md) §3, §9 and §10 and [CONTRACT.md](CONTRACT.md) §0 and §6–§13. All decisions are dated 2026-11-24 unless noted. Status is **Accepted** unless marked otherwise.

| # | Decision |
|---|---|
| [001](#adr-001--free-monthly-credits-no-paid-credits) | Free monthly credits only, no paid credits |
| [002](#adr-002--typescript-monorepo-nestjs--prisma--postgres) | TypeScript monorepo: NestJS + Prisma + Postgres |
| [003](#adr-003--bullmq-on-valkey-for-jobs-cache-otp-and-rate-limits) | BullMQ on Valkey for jobs, cache, OTP and rate limits |
| [004](#adr-004--two-separate-web-apps-brand-and-admin) | Two web apps: brand and admin |
| [005](#adr-005--static-web-exports-served-by-the-backend) | Static web exports served by the backend |
| [006](#adr-006--same-origin-cookie-auth-for-web-bearer-for-mobile-no-bff) | Same-origin cookie auth for web, Bearer for mobile, no BFF |
| [007](#adr-007--authorization-with-casl-and-runtime-editable-admin-roles) | CASL + runtime-editable admin roles |
| [008](#adr-008--contact-gating-as-a-hard-invariant) | Contact gating as a hard invariant |
| [009](#adr-009--money-as-integer-paise-append-only-ledgers) | Money as integer paise, append-only ledgers |
| [010](#adr-010--dual-payment-providers-razorpay--cashfree-admin-switchable) | Dual payment providers, admin-switchable |
| [011](#adr-011--every-third-party-base-url-is-configurable) | Every third-party base URL is configurable |
| [012](#adr-012--all-emulators-isolated-in-plugin-production-identical-main-code) | All emulators isolated in `plugin/` |
| [013](#adr-013--zero-comments-in-code) | Zero comments in code |
| [014](#adr-014--push-via-direct-fcm-http-v1-no-firebase-admin) | Push via FCM HTTP v1, no firebase-admin |
| [015](#adr-015--google-sign-in-verified-against-a-configurable-issuer--jwks) | Google issuer + JWKS configurable |
| [016](#adr-016--production-config-guard) | Production config guard |
| [017](#adr-017--opentofu-one-cloud-per-installation-india-regions) | OpenTofu, one cloud per install, India regions |
| [018](#adr-018--pnpm-velvet-setup-cli-and-github-oidc-deploys) | `pnpm velvet setup` CLI + OIDC deploys |
| [019](#adr-019--blush-as-the-single-default-design-system-superseded-now-velvet-contract-14) | Blush design system |
| [020](#adr-020--flutter-app-kept-and-wired-not-rewritten) | Flutter app kept and wired |
| [021](#adr-021--no-payment-sdk-in-the-mobile-app) | No payment SDK in mobile |
| [022](#adr-022--async-jobs-for-pdf-and-exports-playwright-in-worker-only) | Async jobs for PDF/export, Playwright in the worker |
| [023](#adr-023--scope-cuts-for-v1) | Scope cuts for v1 |

---

## ADR-001 — Free monthly credits, no paid credits

- **Context**: In India, Play Store and App Store rules require store billing for digital credits bought inside the app. Selling credits through Razorpay in the app would break those policies and risk removal from the stores.
- **Decision** (PLAN §9, option A; CONTRACT §0): Creators get a free monthly allowance (default 100, reset on the 1st, IST), and there is no purchase path anywhere. Creators generate revenue for Velvet Pitch through a configurable payout commission (`fee_rules` scope `creator_payout`, default 10%). Applying costs 25–50 credits depending on budget per slot. Razorpay and Cashfree are used for brand payments only.
- **Consequences**:
  - The `buy_credits` and `payment_sheet` screens were removed from Flutter.
  - The credits ledger only records `monthly_free | application_spend | refund | admin_adjust | bonus`.
  - A monthly `credit-reset` job is required. On Azure it runs at 00:05 UTC (05:35 IST), because the IST time cannot be expressed in UTC cron.

## ADR-002 — TypeScript monorepo: NestJS + Prisma + Postgres

- **Context**: The project has a web app, an API and shared types, the team is small, the admin console needs typed contracts, and the database must be managed on all three clouds.
- **Decision**:
  - Node 24 LTS with pnpm 11 workspaces and Turborepo.
  - NestJS 12 (Fastify adapter) with `@nestjs/swagger` for OpenAPI.
  - Prisma 7 (`@prisma/adapter-pg`) on Postgres 17.
  - zod 4 schemas shared through `@velvet/shared`.
  - jose (EdDSA) for tokens and argon2id for passwords.
- **Consequences**:
  - One language from end to end, and OpenAPI drives client codegen.
  - Prisma client extensions handle field encryption.
  - All the majors are new (Nest 12, Prisma 7, Next 16, TS 6/7), so exact versions are pinned and the fallback is the previous major if a library lags.

## ADR-003 — BullMQ on Valkey for jobs, cache, OTP and rate limits

- **Context**: Queue services differ on each cloud (SQS, Service Bus, Pub/Sub). Using them would mean three implementations.
- **Decision**: Use BullMQ 6 on Valkey/Redis with a `{velvet}` prefix, cluster-aware. The same instance also backs the cache, OTP state and rate limits.
- **Consequences**:
  - Queue behaviour is identical on every cloud, and no SQS, SNS or Pub/Sub resources are needed.
  - Valkey uses `noeviction`.
  - After DR, Valkey starts empty, so jobs must be re-derivable from Postgres and idempotent.

## ADR-004 — Two separate web apps (brand and admin)

- **Context**: The admin console exposes PII, KYC and payouts. Brand users must not be able to reach it, and it needs stricter access (SSO, MFA, IP allow-listing).
- **Decision**: Build two Next.js 16 apps, `frontend/apps/brand` and `frontend/apps/admin`, on shared packages (`ui`, `theme`, `api-client`, `web-auth`, `i18n`, `config`).
- **Consequences**:
  - Separate bundles let the admin app sit behind `/admin` or its own `admin.` host with WAF CIDR rules.
  - UI is shared through `@velvet/ui`, at the cost of two build targets.

## ADR-005 — Static web exports served by the backend

- **Context**: Running Next.js servers adds two more deployables, a BFF layer and cross-origin auth complexity on three clouds.
- **Decision** (CONTRACT §7):
  - Both apps use `output: 'export'`. `tools/build-web.mjs` copies them into `backend/build/web/{brand,admin}`.
  - NestJS serves them with `@fastify/static`: `/admin/*` goes to admin, everything except `/v1`, `/docs` and `/admin` goes to brand, with SPA fallback.
  - Dynamic routes use query params (`/campaigns/view/?id=…`), and the locale is chosen on the client.
- **Consequences**:
  - There are only two deployables, `api` and `worker`, and the web and API share one origin.
  - There is no SSR, no Next middleware and no route handlers.
  - The CDN fronts the api for both HTML and API traffic.
  - The backend owns CSP and the security headers.
  - `Dockerfile.api` builds the shared package, both frontends and the backend.

## ADR-006 — Same-origin cookie auth for web, Bearer for mobile, no BFF

- **Context**: Tokens must stay out of browser JS, the web is now same-origin, and mobile needs Bearer tokens.
- **Decision** (CONTRACT §7):
  - When a request carries `X-Client: web`, the backend sets the `__Host-velvet_at` and `__Host-velvet_rt` cookies (HttpOnly, Secure, SameSite=Lax) and leaves tokens out of the body.
  - Cookie-authenticated mutations require `X-CSRF: 1` plus a same-origin `Origin` check.
  - `JwtAuthGuard` accepts either a Bearer token or the cookie.
  - The access token lasts 15 minutes. The refresh token rotates, lasts 30 days and has reuse detection.
- **Consequences**:
  - The backend is the only identity provider, so there is no duplicate user store.
  - The web api-client does single-flight refresh on 401.
  - Mobile keeps its tokens in secure storage.

## ADR-007 — Authorization with CASL and runtime-editable admin roles

- **Context**: The spec (§7.1) says admins create roles at runtime, and every query must be tenant-scoped.
- **Decision**:
  - Permission keys are fixed in `@velvet/shared` (`<resource>.<action>`), while roles and their mappings are database rows.
  - CASL `AbilityFactory` builds the rules, and `accessibleBy()` scopes the queries.
  - Nine admin roles and four brand roles are seeded.
  - Sensitive actions also require MFA step-up.
- **Consequences**:
  - New permissions need a code change; new roles do not.
  - A BOLA e2e suite is required in CI.
  - `integration.manage` was added for §9 (granted to super_admin and finance).

## ADR-008 — Contact gating as a hard invariant

- **Context**: The business is a managed marketplace, so disintermediation (brands contacting creators directly) is the main revenue risk (spec §10).
- **Decision**: Layer four defences:
  1. An isolated, encrypted contact table.
  2. A brand-facing Prisma client that omits contact fields.
  3. Whitelisted DTOs (`CreatorPublic`).
  4. A free-text contact detector with masking, review and strikes.

  Admin contact reveals require a reason code and are audited.
- **Consequences**: CI includes an OpenAPI schema scan and an e2e canary grep. Brand endpoints never return email, phone, WhatsApp, socials or the rate. Moderation adds a review queue and a strike policy (3 strikes → warning, 5 → suspension).

## ADR-009 — Money as integer paise, append-only ledgers

- **Context**: Floating-point rounding, double-spends and replayed webhooks are classic payment bugs.
- **Decision**:
  - All money is `bigint` paise, in fields suffixed `Paise`.
  - Credits and payout ledgers are append-only and use row-locked transactions with idempotency keys.
  - Webhooks are deduplicated on `(provider, event_id)`, and state machines only move forward.
  - Invoice numbers are gap-free.
- **Consequences**:
  - Clients format amounts in Indian grouping.
  - Corrections are new rows: refunds, adjustments and credit notes.
  - A discrepancy produces an adjustment payout plus a penalty of 2× the difference as a credit note.

## ADR-010 — Dual payment providers (Razorpay + Cashfree), admin-switchable

- **Context**: Relying on one provider is a risk for outages, account holds and activation lead times. Cashfree also offers Secure ID KYC.
- **Decision** (CONTRACT §9):
  - Both providers are fully integrated behind interfaces.
  - Nine capabilities are configured independently in `integration_settings`, each with a primary provider, an optional fallback and a `test|live` mode.
  - `ProviderRouter` falls back on outages, but payouts never switch mid-transfer.
  - Every record stores its provider, and a provider can be selected only when its secrets are configured and healthy.
- **Consequences**:
  - The provider can be switched at runtime from Admin → Integrations (step-up, audited), with no deploy.
  - There are more adapters and webhooks to maintain.
  - The web app loads either Razorpay `checkout.js` or the Cashfree SDK v3 depending on `GET payments/config`.
  - No vendor SDKs are used; everything is plain `fetch`.

## ADR-011 — Every third-party base URL is configurable

- **Context**: Local and CI testing need emulators, but the code must stay identical to production.
- **Decision** (CONTRACT §10, §13): Every provider adapter reads its base URL from config, and the defaults are the real production URLs. This covers payments, social, messaging, FCM, Google OIDC/JWKS, KYC, Resend and the cloud SDK endpoints.
- **Consequences**:
  - The env schema has many keys.
  - Emulators can be swapped in without code branches.
  - In prod, a guard rejects non-production values (ADR-016).

## ADR-012 — All emulators isolated in `plugin/`, production-identical main code

- **Context**: Mock flags and fake providers inside production code create risk: a mock path can be left enabled, and untested branches reach production.
- **Decision** (CONTRACT §11):
  - Everything that imitates a third party lives only in `plugin/`: the Floci cloud emulators, payments, social, messaging, push, KYC, Mailpit, the local console and the gateway.
  - Main code has zero mock code or mock flags. Even dev conveniences such as console OTP and a local KMS adapter were removed.
  - The plugin works in two modes: overlay (env file points base URLs at plugin hosts) or transparent (Caddy + CoreDNS + local CA answer for real hostnames).
- **Consequences**:
  - Local development requires Docker and the plugin stack.
  - `plugin/` is excluded from images, infra and deploy, though CI e2e may use it.
  - The Flutter `USE_MOCK` demo remains as an explicit opt-in that is off by default.

## ADR-013 — Zero comments in code

- **Context**: The owner chose this rule for code hygiene. Documentation belongs in `docs/`.
- **Decision** (CONTRACT §12): No comments of any kind are allowed in source or config files. This covers JSDoc, Dart doc, YAML/HCL/Dockerfile/shell `#`, HTML, SQL and Prisma comments, TODOs and license headers. Exceptions are what is functionally required: shebangs, Dockerfile `# syntax=`, and unavoidable lint or ts directives. Markdown docs are exempt.
- **Consequences**:
  - All intent must be documented in `docs/` (including `NOTES-*.md`) or expressed through naming.
  - Pinned GitHub Actions SHAs have no `# vX` hints.
  - A comment-strip pass is scheduled.

## ADR-014 — Push via direct FCM HTTP v1 (no firebase-admin)

- **Context**: firebase-admin hardcodes Google endpoints, which conflicts with ADR-011 and ADR-012, and it is a heavy dependency.
- **Decision** (CONTRACT §13): The backend signs a service-account JWT with jose, exchanges it at `GOOGLE_TOKEN_URL` for an access token, and POSTs to `${FCM_API_BASE}/v1/projects/${FCM_PROJECT_ID}/messages:send`.
- **Consequences**:
  - Push is emulated locally by `plugin/push`.
  - The `FCM_CREDENTIALS` secret holds the service-account JSON.
  - Mobile still uses `firebase_messaging` on the device.

## ADR-015 — Google Sign-In verified against a configurable issuer + JWKS

- **Context**: Google ID tokens must be verifiable locally without changing the issuer logic.
- **Decision** (CONTRACT §13): The issuer comes from `GOOGLE_OIDC_ISSUER` (default and local value `https://accounts.google.com`). Keys come from `GOOGLE_JWKS_URL`, which points at `plugin/social` locally; it serves the local and real Google keys combined.
- **Consequences**: The same verifier code runs everywhere. Staff SSO uses the same path, and `STAFF_EMAIL_DOMAINS` can optionally restrict domains.

## ADR-016 — Production config guard

- **Context**: Emulator settings could leak into production config.
- **Decision** (CONTRACT §13): When `APP_ENV=prod`, config validation rejects loopback or private hosts, plain-http base URLs, `NODE_EXTRA_CA_CERTS`, `OTP_PROVIDER=console` and `KYC_PROVIDER=mock`.
- **Consequences**: A misconfigured production boot fails fast instead of silently talking to emulators.

## ADR-017 — OpenTofu, one cloud per installation, India regions

- **Context**: The operator wants to choose AWS, Azure or GCP. DPDP and residency considerations, plus latency, favour India regions.
- **Decision**:
  - OpenTofu ≥ 1.10 (MPL license, state encryption) with one stack per cloud under `infra/{aws,azure,gcp}`.
  - A shared output and env contract (`infra/contract`, `infra/modules/app-contract`).
  - Primary and DR regions are both in India.
  - Compute is ECS Fargate, Container Apps or Cloud Run.
  - Helm/Kubernetes is deferred to phase 2.
- **Consequences**:
  - Three stacks must be maintained, but the app sees identical env keys.
  - Costs differ by cloud; Azure is about 2× because of Front Door Premium, with a Standard option documented.
  - Terraform ≥ 1.10 also works.

## ADR-018 — `pnpm velvet setup` CLI and GitHub OIDC deploys

- **Context**: Bootstrapping state, identities, secrets and GitHub environments by hand on three clouds is error-prone.
- **Decision**:
  - An idempotent CLI (`tools/velvet-cli`) handles preflight, prompts, tfvars generation, bootstrap, secret seeding, GitHub environments and variables, and DNS output. Its other commands are `deploy`, `secrets set`, `doctor` and `destroy`.
  - CI deploys through GitHub OIDC with no long-lived credentials.
  - Staging deploys from `main`; prod deploys from `v*` tags with a required reviewer.
- **Consequences**:
  - `.velvet/config.json` and the tfvars are committed (they hold no secrets).
  - Secrets live only in the cloud secret store.
  - Unset secrets stay `__SET_ME__` and count as not configured.

## ADR-019 — Blush as the single default design system (superseded: now Velvet, CONTRACT §14)

- **Context**: The Flutter mockup had many themes, and the web needed a matching look.
- **Decision** (CONTRACT §6): Blush is the default on every surface: Flutter, both web apps, PDFs and images. It uses exact light and dark tokens, the Figtree font, and the same component names on both platforms.
- **Consequences**:
  - Old Flutter themes remain selectable only in Theme Studio.
  - Image art direction follows the Blush palette ([IMAGES.md](IMAGES.md)).
  - Contrast tests exist on Flutter.

## ADR-020 — Flutter app kept and wired, not rewritten

- **Context**: A complete Flutter mockup existed (69 Dart files, mock JSON).
- **Decision**:
  - Keep `velvet_pitch_app/` in place and add typed models, repositories, a dio client with refresh, go_router deep links, secure storage, FCM and uploads.
  - Plan the upgrade to Flutter 3.44.
  - Typed models are hand-written; codegen is deferred.
- **Consequences**: The iOS Xcode project still has to be generated, and the mock repositories remain as an opt-in demo.

## ADR-021 — No payment SDK in the mobile app

- **Context**: Store billing rules (ADR-001) apply, and brand payments are B2B invoices.
- **Decision**: The mobile app opens `${WEB_BASE_URL}/billing/?invoice=<id>` for brand payments. Neither the Razorpay nor the Cashfree SDK ships in the app.
- **Consequences**: Mobile releases need less payment compliance work, and checkout logic lives only in the web.

## ADR-022 — Async jobs for PDF and exports, Playwright in worker only

- **Context**: PDFs need Indic fonts and HTML templates, and exports can be large.
- **Decision**:
  - PDFs are rendered by Playwright (Chromium) only in the worker image, with JavaScript disabled and network access restricted.
  - Excel exports are streamed with exceljs, with cells sanitised against formula injection.
  - The pattern is `POST` → `{jobId}`, then poll `GET /v1/jobs/:id`.
- **Consequences**: The api image stays lean. Clients carry a job-polling helper (`useJob`, `JobRunner`).

## ADR-023 — Scope cuts for v1

- **Decision** (PLAN §9):
  - No third-party creator data (Modash etc.) in v1; there is an adapter slot only.
  - TikTok, X, Moj and Josh are out of scope (ban, cost or no API), with manual entry plus proof instead.
  - Trust ML (GBM + SHAP) waits for phase 2, once labels exist.
  - Kubernetes is optional and comes in phase 2.
- **Consequences**: Instagram and YouTube are the only `SocialPlatform` values. If Meta app review is delayed, the fallback is manual metric entry plus screenshot proof.
