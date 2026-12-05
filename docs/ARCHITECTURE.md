# Velvet Pitch — Architecture

Read with [CONTRACT.md](CONTRACT.md) (binding names and shapes), [PLAN.md](PLAN.md) (scope and stack) and [DECISIONS.md](DECISIONS.md) (why). Per-module detail lives in `NOTES-*.md`.

---

## 1. System diagram

```mermaid
flowchart LR
  subgraph Clients
    APP[Flutter app<br/>creator + brand]
    BW[Brand web<br/>browser]
    AW[Admin web<br/>browser]
  end

  subgraph Edge
    CDN[CDN + WAF<br/>CloudFront+WAF / Front Door / LB+Cloud CDN+Armor]
  end

  subgraph Cloud["Chosen cloud (India region)"]
    API[api container<br/>NestJS + Fastify<br/>/v1 · /docs · / · /admin]
    WK[worker container<br/>BullMQ consumers<br/>PDF via Playwright]
    JOBS[Scheduled jobs<br/>worker image + JOB_NAME]
    PG[(Postgres 17)]
    VK[(Valkey / Redis)]
    OBJ[(Object storage<br/>public media + private KYC)]
    KMS[KMS / Key Vault / Cloud KMS]
    MAIL[SES / ACS / Resend / Postmark]
    SEC[Secret store]
  end

  subgraph ThirdParty["Third parties"]
    PAY[Razorpay · RazorpayX<br/>Cashfree PG · Payouts · Secure ID]
    SOC[Instagram · Facebook Graph<br/>YouTube · Google OAuth/OIDC]
    MSG[MSG91 · Gupshup WhatsApp/SMS]
    FCM[FCM HTTP v1]
    KYC[Signzy · IDfy]
  end

  APP -->|Bearer JWT| CDN
  BW -->|cookies + X-CSRF| CDN
  AW -->|cookies + X-CSRF, admin CIDR| CDN
  CDN --> API
  CDN -->|cdn.| OBJ
  API --> PG
  API --> VK
  API --> OBJ
  API --> KMS
  API --> PAY
  API --> SOC
  API --> MSG
  WK --> PG
  WK --> VK
  WK --> OBJ
  WK --> MAIL
  WK --> FCM
  WK --> SOC
  WK --> PAY
  JOBS --> VK
  API --> KYC
  PAY -->|webhooks| CDN
  SOC -->|deauth / deletion| CDN
  KYC -->|webhooks| CDN
  SEC -.-> API
  SEC -.-> WK
```

The system has two deployables, `api` and `worker`, plus a `migrate` job that runs on the api image before each rollout. The scheduled jobs are the worker image started with `JOB_NAME`.

---

## 2. Request flow

1. A client resolves `app.<domain>`, `admin.<domain>` or `api.<domain>`. All three hosts route through the edge (CDN + WAF) to the **same api service**. `cdn.<domain>` serves public media straight from the bucket.
2. At the edge, the WAF applies managed rules, rate limits (never on payment webhook paths) and the admin CIDR allow-list on `/admin/*` and on the `admin.` host.
3. Inside the api (NestJS on Fastify, port 8080 by default; set `PORT`, the local `.env` uses 8090), routing works like this:
   - `/v1/*` goes to the controllers: global `JwtAuthGuard`, then `KindsGuard`, `PermissionsGuard`, `StepUpGuard`, zod pipes, an audit interceptor and the error filter.
   - `/docs` serves the OpenAPI UI.
   - `/admin/*` serves `build/web/admin` as a static file, with SPA fallback to `admin/index.html`. It can be restricted by the `ADMIN_HOSTS` Host header and by `ADMIN_ALLOWED_CIDRS`.
   - Everything else serves `build/web/brand`, falling back to `index.html` and then `404.html`.
   - Caching: `/_next/static/*` is long-cached and HTML is `no-cache`. The backend sets CSP and the security headers (`src/web/csp.ts`, `src/web/static-web.ts`).
4. Slow work (PDFs, exports, metrics polling, payouts, notifications, retention) is enqueued to BullMQ on Valkey. Clients poll `GET /v1/jobs/:id` for results.
5. Uploads never pass through the api. The client calls `POST /v1/uploads/presign`, `PUT`s the file straight to the bucket, then passes the `key` to the owning endpoint.

---

## 3. Backend modules

`backend/src/app.module.ts` imports `CoreModule` (global) and five domain modules. Every module reads config only through the env contract. None of them contains mock code.

| Module | Path | Responsibilities |
|---|---|---|
| **core** | `modules/core`, `infra/*`, `common/*` | Auth (OTP, password, Google, MFA, sessions, tokens), `me`, lookups, uploads presign, async jobs registry, notifications (push + email), hash-chained audit log, health. Infra: `PrismaService` with a field-encryption extension, `BrandPrismaService` (contact fields omitted), `CryptoService` (envelope encryption + blind index), storage/KMS/mail cloud adapters, OTP providers, `PushService`, `QueueService` / `JobRegistry`, cache, rate limit. Common: guards, decorators, CASL `AbilityFactory`, pagination, `AppError`. |
| **marketplace** | `modules/marketplace` | Creators, brands, team and invites, campaigns and campaign requests, delegation / auto-approve, applications and submissions, the credits wallet and ledger, portfolio, the moderation (contact detector), media attach, settings, blocked lists, and the marketplace notifier. Imports `IntelModule`. |
| **money** | `modules/money` | Integration settings and `ProviderRouter`; payment, payout and KYC provider adapters (Razorpay, RazorpayX, Cashfree PG/Payouts/Secure ID, Signzy, IDfy); brand checkout; GST invoices and credit notes; fee rules; payouts and batches (maker-checker); TDS; discrepancies and penalties; KYC; documents (PDF); exports (xlsx/csv); webhooks; reconciliation. |
| **intel** | `modules/intel` | Instagram/YouTube OAuth connect, token refresh, tracked posts and metrics polling, profile sync, snapshots, trust score, tier benchmarks, hashtag intel, house accounts, and brand/creator/admin reports. Exports `SocialService`, `MetricsService`, `TrustService`, `ReportsService`, `HashtagService`. |
| **admin** | `modules/admin` | Every `admin/*` route not owned by another group: overview, creators (search, contact reveal), brands, campaigns, campaign requests, approvals, execution stage, moderation queue, RBAC role editor, staff, audit query and verify. Reuses other modules' services; contact reveals go to `PiiAccessLog`. |
| **privacy** | `modules/privacy` | DPDP: notices (en/hi), consents (append-only), data subject requests (access export, correction, erasure, grievance) with SLA, retention sweep, legal holds, guardian consent and the minors gate (`@RequireAdultOrGuardian`), security incidents with breach timers. |

Ownership of `admin/*` routes is split by group: money owns `admin/kyc|payouts|payout-batches|discrepancies|fee-rules|integrations|invoices`, intel owns `admin/creators/:id/trust*`, `admin/intel/*` and `admin/reports/overview`, and privacy owns `admin/dsr|guardian-consents|incidents`.

---

## 4. Data model overview

There are six Prisma schema files under `backend/prisma/schema/`. PKs are uuids. Money is `bigint` paise. Timestamps are UTC, and IST is used for business days.

| Domain | File | Prisma models |
|---|---|---|
| Identity & access + lookups | `base.prisma` | User, AuthSession, RefreshToken, OtpChallenge, PasswordReset, WebauthnCredential, Role, Permission, RolePermission, UserRole, AuditLog (hash-chained), Notification, DeviceToken, Job, Upload, IdempotencyKey, Category, Tier, Language, City |
| Marketplace | `marketplace.prisma` | Brand, BrandMember, BrandInvite, Creator, CreatorContact (encrypted, isolated), CreatorLanguage, PortfolioItem, PortfolioTemplate, Campaign, CampaignDeliverable, CampaignCriteria (+ Tier / Language / Location joins), CampaignRequest, DelegationRule, Application, ApplicationEvent, ApplicationSubmission, CreditWallet, CreditLedger (append-only), ModerationItem, UserViolation, UserSetting, BrandSetting, SystemSetting, CreatorBlockedBrand, BrandBlockedCreator |
| Money | `money.prisma` | IntegrationSetting, ProviderHealth, PaymentOrder, VirtualAccount, PayoutAccount, PayoutBatch, Payout, TdsEntry, FeeRule (versioned), InvoiceSequence, Invoice, InvoiceLine, CreditNote, Discrepancy, Penalty, KycDocument, CreatorKyc, KycVerification, WebhookEvent |
| Intel | `intel.prisma` | SocialAccount, OauthToken, ProfileSnapshot, FollowerDaily, TrackedPost, PostMetricSnapshot, CampaignMetricsDaily (cumulative), TrustScore (versioned, `seq`), TrustOverride, TierBenchmark, MediaPost, MediaHashtag, MediaCommentSample (hashed usernames), HashtagQuery, HouseAccount, ApiUsage, ApiQuotaState, MetaDeletionRequest + materialized views (`prisma/sql/intel_views.sql`) |
| Admin | `admin.prisma` | StaffProfile, AdminNote, PiiAccessLog, StaffInvite, CreatorAdminMeta |
| Privacy | `privacy.prisma` | PrivacyNoticeVersion, ConsentPurpose, ConsentRecord, DsrRequest, RetentionPolicy, RetentionLog, ErasureNotice, GuardianConsent, SecurityIncident, Processor, LegalHold |

PII handling:
- Creator contact, PAN, GSTIN and bank account numbers are envelope-encrypted with the cloud KMS. A blind index (HMAC) supports de-duplication and lookup.
- For Aadhaar, only the last 4 digits and the vendor reference are stored.
- Moderated originals are kept only encrypted (`originalEnc`).

---

## 5. Background jobs and schedules

Queues live on Valkey with prefix `{velvet}`. Modules register handlers with `JobRegistry.register` and schedules with `JobRegistry.registerScheduler` (BullMQ job schedulers). In the cloud, `infra/contract/outputs.md` §6 also defines seven platform-scheduled jobs that start the worker image with `JOB_NAME`.

| Queue | Job | Schedule (in-process, IST unless noted) | Owner |
|---|---|---|---|
| metrics | `track-post` | on demand (submission) | intel |
| metrics | `metrics-poll` | every 5 min (picks due posts: 2–3 h → 6 h → 12–24 h cadence by post age) | intel |
| metrics | `profile-sync` | 01:00 fan-out; also on connect | intel |
| metrics | `token-refresh` | 04:00 | intel |
| trust | `trust-nightly` | 02:00 | intel |
| trust | `tier-benchmarks` | 00:30 on the 1st | intel |
| hashtags | `hashtag-refresh` | 03:30 | intel |
| reconcile | `credit-reset` (`credits-monthly-reset`) | `5 0 1 * *` (00:05 on the 1st) | marketplace |
| payouts | `payout-cycle` | 06:00 (auto-batch → draft for finance) | money |
| payouts | `payout-reconcile` | every 30 min | money |
| payouts | `create-payout`, `release-batch` | on demand | money |
| reconcile | `payment-reconcile` | every 15 min | money |
| retention | `kyc-aadhaar-purge` | 02:30 (raw masked scans kept 30 days) | money |
| retention | `retention-sweep` | 02:30 | privacy |
| retention | `consent-withdrawn`, `dsr-access-export`, `incident-notify` | on demand | privacy |
| retention | `idempotency-purge`, `upload-purge`, `otp-purge` | 03:15 / 03:30 / 03:45 (server tz) | core |
| reconcile | `audit-verify` | 04:00 (server tz) | core |
| pdf | `invoice`, `credit-note`, `creator-invoice`, `rate-card`, `portfolio` | on demand | money |
| export | `export` | on demand | money |

The platform-scheduled `JOB_NAME` jobs (cloud cron) are `metrics-poll`, `token-refresh`, `trust-nightly`, `hashtag-refresh`, `credit-reset`, `payout-cycle` and `retention-sweep`. Their infra times differ from the in-process ones (see [KNOWN-GAPS.md](KNOWN-GAPS.md)). Every job is idempotent.

---

## 6. Auth model

| Actor | Primary | Session | Extra |
|---|---|---|---|
| Creator | Phone OTP via WhatsApp auth template → SMS (DLT) fallback; Google Sign-In | Bearer access + refresh (mobile), cookies (web) | — |
| Brand member | Email + password, email OTP for signup / verification, Google Sign-In | same | brand role (owner, campaign_manager, analyst, finance) |
| Velvet Pitch staff | Google Sign-In (Workspace; invites can be restricted with `STAFF_EMAIL_DOMAINS`) or password | cookies on `/admin` | **MFA required** (TOTP via otplib, WebAuthn via simplewebauthn); **step-up** for sensitive actions |

- **OTP**: 5-minute TTL, 5 attempts, 3 sends per 10 minutes. Providers are `msg91`, `gupshup` (WhatsApp + SMS) and `email`, picked by `OTP_PROVIDER`. There is no console provider; locally, the plugin messaging emulator captures the codes.
- **Tokens**: the access token is an EdDSA JWT (jose) with a 15-minute life. The refresh token is opaque, rotating and valid for 30 days, with reuse detection: replaying an old refresh token revokes the whole session family. Passwords use argon2id. The JWT key rotates every 90 days, and old and new `kid` are published during the overlap.
- **Web**:
  - Web clients send `X-Client: web` on `/v1/auth/*`. The backend then sets `__Host-velvet_at` (15 min) and `__Host-velvet_rt` (path `/v1/auth`, 30 days), both HttpOnly, Secure and SameSite=Lax, and leaves the tokens out of the response body.
  - `JwtAuthGuard` accepts either a Bearer token or the cookie.
  - Cookie-authenticated mutating requests must send `X-CSRF: 1` and pass a same-origin `Origin` check.
  - There is no BFF; the backend is the only identity provider.
- **Google**: ID tokens are verified against `GOOGLE_OIDC_ISSUER` and `GOOGLE_JWKS_URL`.
- **MFA / step-up**: `POST auth/login` returns `{mfaRequired, mfaToken}` for admins, and `POST auth/mfa/verify` completes the login. `@RequireStepUp` endpoints need a fresh MFA proof no older than `STEP_UP_MAX_AGE_SEC`. These include viewing KYC documents, releasing payout batches, retrying payouts, changing integrations and refunding penalties.

---

## 7. RBAC

- Authorization uses CASL (`@casl/ability` + `@casl/prisma`). `AbilityFactory.forUser(user)` builds the rules from the user's kind, brand membership and admin roles. Queries go through `accessibleBy()`, so tenant scoping is enforced on the server.
- **Permissions** are fixed keys in `packages/shared/src/permissions.ts` (`<resource>.<action>`), for example `creator.read_contact`, `kyc.view_document`, `payout.release`, `role.manage`, `integration.manage` and `dsr.manage`.
- **Admin roles** are database rows. Admins can create and edit roles at runtime. The seeded roles are super_admin, brand_onboarding, creator_onboarding, campaign_support, creator_support, creator_approval, execution, finance and compliance. Endpoints declare `@RequirePermissions(...)`. Role and staff changes are audited.
- **Brand roles** are fixed:
  - `owner` manages the team and billing.
  - `campaign_manager` can decide and edit.
  - `analyst` is read-only.
  - `finance` handles billing and can read campaigns.
  - The last owner cannot be removed (409 `LAST_OWNER`).
  - `BrandScopeGuard` caches membership under `brand-member:{brandId}:{userId}`.
- **Guards** run in this order: `JwtAuthGuard` (global, `@Public` opt-out) → `KindsGuard` (`@Kinds`) → `PermissionsGuard` → `StepUpGuard`.
- CI runs a BOLA e2e suite against every brand- and creator-scoped endpoint.

---

## 8. Contact gating and moderation

Velvet Pitch is a managed marketplace, so brands must never reach creators directly. Four layers enforce this:

1. **Storage isolation**: email, phone and WhatsApp live in an encrypted `creator_contact` table. Brand-facing code reads through `BrandPrismaService`, whose global `omit` drops contact fields.
2. **DTO whitelist**: every brand response maps creators through `toCreatorPublic` / `CREATOR_PUBLIC_SELECT`, which excludes email, phone, WhatsApp, socials and `ratePaise`. A CI test scans the brand OpenAPI schemas, and an e2e canary greps every brand endpoint for seeded contact values.
3. **Admin reveal**: `POST admin/creators/:id/reveal-contact {reasonCode}` requires `creator.read_contact`, is logged in `PiiAccessLog` and is audited. Contact columns in admin exports need the same permission plus a reason code.
4. **Free-text moderation**: `scanContact` from `@velvet/shared` finds Indian mobile numbers (libphonenumber), emails (including "at/dot" spellings), wa.me / t.me links, UPI IDs, @handles and number words in English and Hindi.
   - It runs on application notes, submission captions, campaign title / guidelines / deliverables, campaign-request briefs, creator bio, portfolio fields and brand `about`.
   - A `mask` result masks the text automatically and adds a warning with strike 0.
   - A `review` result masks the text, queues a `pending` moderation item and adds strike 1.
   - At 3 active strikes the user gets a warning; at 5 the user is suspended and their sessions are revoked.
   - Admins resolve items with `allow` (restores the original), `mask` or `strike`.

---

## 9. Payments and provider routing (CONTRACT §9)

```mermaid
flowchart LR
  REQ[Capability call<br/>e.g. brand_checkout] --> R{ProviderRouter.for}
  R -->|primary| P1[Razorpay adapter]
  R -->|fallback on network/timeout/429/5xx| P2[Cashfree adapter]
  S[(integration_settings<br/>cached 5 s + Redis 60 s)] --> R
  P1 --> REC[(record stores provider + refs)]
  P2 --> REC
  WH[webhooks/razorpay · razorpayx<br/>cashfree · cashfree-payouts] --> REC
```

- **Capabilities** (each switched independently, at runtime, from Admin → Integrations): `brand_checkout`, `payment_links`, `virtual_accounts`, `refunds`, `payouts`, `bank_verification`, `kyc_pan`, `kyc_gstin` and `kyc_digilocker`. Each capability has `enabled`, a primary provider, an optional fallback and a `test|live` mode.
- **Selection**: a provider can be selected only when its secrets are present and its health check passes. Razorpay key prefixes must match the mode.
- **Fallback**:
  - Outage errors fall through to the fallback provider.
  - Payouts never fall back mid-transfer: the provider is fixed when a batch is released.
  - Each record stores its `provider` and provider references, so webhooks and reconciliation keep working after a switch.
- **Brand checkout**: `GET payments/config` returns the provider, key and script URL. `POST brand/invoices/:id/pay` creates the order. The web app loads Razorpay `checkout.js` or the Cashfree JS SDK v3, and `POST brand/payments/verify` confirms the payment. The mobile app sends brands to web billing; it contains no payment SDK.
- **Payouts**:
  - Setup: contact → fund account / beneficiary → ₹1 penny drop with name match.
  - The payout amount is gross − commission − TDS. Payouts stay `on_hold` until KYC passes and the bank account is verified.
  - `payout-cycle` builds draft batches, and finance releases them with maker-checker and step-up.
  - The UTR comes in by webhook. Transfers use idempotency headers.
- **Webhooks**: Razorpay signs with hex HMAC-SHA256 of the raw body; Cashfree signs with base64 HMAC-SHA256 of the timestamp plus the raw body. `webhook_events(provider, event_id)` is unique. State machines only move forward.
- **Ledger rules**:
  - Credits and payouts are append-only, use row-locked transactions and carry idempotency keys.
  - Invoice numbers are gap-free (`VP/2026-27/0001`).
  - Discrepancy: the creator is paid the difference and the brand gets a penalty of 2× the difference as a credit note.

---

## 10. Social tracking, trust score and hashtag intel

- **Connect**: Instagram Login API (`instagram_business_basic`, `_manage_insights`) and Google OAuth for YouTube Analytics. A YouTube API key covers public stats. Callbacks go to `/v1/social/:platform/callback`. The redirect goes to the web settings page when the client sent `X-Client: web`; otherwise it goes to the app deep link.
- **Tracking**:
  1. A submission URL is parsed into a canonical Instagram or YouTube post and creates a `tracked_posts` row, then enqueues `track-post`.
  2. The first metrics set the application to `live`.
  3. Polling decays as the post ages: every 2–3 h for the first 48 h, every 6 h up to 7 days, and every 12–24 h up to 30 days.
  4. `campaign_metrics_daily` holds cumulative IST-day totals.
- **Quotas**:
  - YouTube: each call costs units, the daily budget follows the Pacific day, and `quotaExceeded` pauses calls.
  - Instagram: a per-account token bucket plus back-off on the usage headers. Error codes 4, 17, 32, 613 and 80002 pause calls.
  - An expired token (Instagram 190, Google `invalid_grant`) marks the account `reauth_required` and notifies the creator.
- **Trust score (0–100)**:
  - Formula: (0.65 × Authenticity + 0.35 × Reliability) × freshness.
  - Authenticity: six robust-z components measured against tier benchmarks for the same platform and tier.
  - Reliability: uses a prior of 70 with k = 3.
  - Freshness: decays from 1 to 0.85 between 7 and 30 days.
  - Stability: the score moves at most ±10 per day, and band changes need a 2-point margin.
  - Caps: upheld fraud → 30; two or more unexplained spikes in 90 days → 55; no token → `unverified`.
  - Bands are `excellent | good | review | high_risk | unverified`.
  - `trust-nightly` recomputes the score. Admins see a component breakdown, and their overrides are audited.
- **Hashtag intel**:
  - Hashtags come from the regex `#[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*`, which keeps Indic combining marks.
  - Per-creator lift uses empirical-Bayes shrinkage (k = 5, n ≥ 3), and `lowEvidence` flags thin data.
  - Cohort recommendations group creators by category, tier and language. Week-over-week trending covers the rest.
  - Results live in materialized views refreshed nightly.
  - Competitor research uses Velvet Pitch-owned Instagram Business house accounts (30 tags per 7-day cap).
- **Consent**: intel features check the `social_insights` consent, and analytics checks `analytics`.

---

## 11. Privacy and DPDP

- **Notices**: versioned (en + hi). The current notice is served from `GET privacy/notice`.
- **Consent purposes**: `account`, `kyc_payouts`, `social_insights`, `analytics` and `marketing`. Consent records are append-only, so a withdrawal is a new row that triggers the `consent-withdrawn` job.
- **Data subject requests**: access (export job), correction, erasure (`erasure.service.ts`, subject to legal holds) and grievance, each with an SLA due date. Admins work the queue with `dsr.manage`.
- **Retention**: per-entity and field-group policies, enforced by the `retention-sweep` job and recorded in `retention_log`. Aadhaar scan purge runs after 30 days. Logs are kept for 365 days in India.
- **Minors**: `@RequireAdultOrGuardian` on creator apply and payout, with age taken from `users.date_of_birth` or `creators.is_minor`. Guardian consent is verified by staff.
- **Breach workflow**: `security_incidents` tracks the CERT-In 6-hour clock and the DPDP Board initial and 72-hour clocks, and sends bulk user notification ([RUNBOOK.md §6](RUNBOOK.md)).
- **Data residency**: all data stays in India regions, including backups and DR.

---

## 12. Multi-cloud adapters and the env contract

- `CLOUD_PROVIDER=aws|azure|gcp` selects the adapters through factories in `src/infra/cloud/`:

  | Concern | AWS | Azure | GCP |
  |---|---|---|---|
  | Storage | `s3.storage.ts` | `azure-blob.storage.ts` | `gcs.storage.ts` |
  | KMS | `aws-kms.ts` | `azure-keyvault.kms.ts` | `gcp-kms.ts` |
  | Mail | `ses.mail.ts` | `acs.mail.ts` | `resend.mail.ts` / `postmark.mail.ts` / `smtp.mail.ts` |

- **Env contract**: the same keys exist on every cloud (PLAN §6, `infra/contract/env.schema.json`, `infra/contract/outputs.md`).
  - Secrets are injected from the platform secret store and never stored in the repo or tfvars.
  - Every third-party base URL is configurable, with real production URLs as defaults (CONTRACT §10).
- **Production guard**: when `APP_ENV=prod`, config validation rejects loopback or private hosts, plain-http base URLs, `NODE_EXTRA_CA_CERTS`, `OTP_PROVIDER=console` and `KYC_PROVIDER=mock`.
- **Infra**: each cloud has an OpenTofu stack (`infra/{aws,azure,gcp}/{bootstrap,modules,stack,envs}`) behind a shared output contract (`infra/modules/app-contract`). `pnpm velvet setup` drives bootstrap and secrets, and `deploy.yml` uses GitHub OIDC (no static credentials).

---

## 13. Local emulation via `plugin/`

Everything that imitates a third party lives in `plugin/`. The main code has no mock flags or fake providers, and it runs its real adapters against emulators.

| Plugin | Emulates | Port |
|---|---|---|
| `plugin/cloud` | Floci AWS / Azure / GCP + Mailpit | 4566 / 4577 / 4588, SMTP 1025, UI 8025 |
| `plugin/payments` | Razorpay, RazorpayX, Cashfree PG / Payouts / Secure ID | 4010 |
| `plugin/social` | Instagram, Facebook Graph, YouTube, Google OAuth/OIDC (serves combined local + real Google JWKS) | admin 4600, vhosts 4601–4608 |
| `plugin/messaging` | MSG91, Gupshup, WhatsApp | 4700 |
| `plugin/push` | FCM HTTP v1 | 4710 |
| `plugin/kyc` | Signzy, IDfy | 4720 |
| console | Velvet Pitch Local Console UI | 4800 |

Two modes:
- **Overlay (default)**: `plugin/env/local.env` sets the §10 base-URL keys and test credentials to plugin hosts. Start it with `pnpm plugin:up`, which layers `plugin/compose.plugin.yml` over the root compose file.
- **Transparent (optional)**: `plugin/gateway` (Caddy + CoreDNS + a local CA) answers for real hostnames such as `api.razorpay.com`, `graph.instagram.com` and `fcm.googleapis.com`. Containers get `NODE_EXTRA_CA_CERTS` and custom DNS, so even the base URLs stay at their production defaults.

Cloud emulation picks a cloud through `plugin/cloud/env/{aws,azure,gcp}.env`. All three emulators run at once, so you switch clouds by changing only the env file. Production images, infra and deploy workflows never reference `plugin/` (`.dockerignore` excludes it). CI may use it for e2e.

---

## 14. Design system — Velvet (formerly Blush)

Velvet is the default theme in Flutter, the brand web, the admin web, PDFs and images (CONTRACT §14; the earlier Blush design of §6 is superseded). Web offers light and dark only (default light); Flutter offers system, light and dark (default system). It looks like a soft social app:
- **Canvas**: a rose → lavender gradient (`#F0A8BF → #F7D5E0 → #ECE6FA`) with a pink glow at the top left.
- **Surfaces**: frosted white cards (78% opacity, backdrop blur 24) with large radii (32/28/24) and pill shapes everywhere.
- **Controls**: black "ink" pill CTAs with a white circular trailing icon chip, and a floating dark pill bottom nav with circular items.
- **Typography**: Figtree, with tabular numbers.
- **Dark mode**: tokens have exact light and dark values. Web: light or dark only (default light, key `velvet-theme-mode`). Flutter: system, light or dark (default system). The choice is persisted.
- **Implementations**:
  - Flutter: `lib/shared/widgets/velvet/` (`GradientScaffold`, `GlassCard`, `PillButton`, `FloatingPillNav`, …).
  - Web: `@velvet/theme` (`velvet.css` Tailwind 4 tokens, `tokens.ts`) and `@velvet/ui` components with the same names. Web dark mode uses `next-themes` with the `.dark` class and two modes (light, dark).
  - Legacy Flutter themes stay selectable in Theme Studio.
- **Default images**: listed in [IMAGES.md](IMAGES.md), with fallbacks when a network image fails to load.
