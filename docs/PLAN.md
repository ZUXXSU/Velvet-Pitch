# Velvet Pitch — Production Build Plan

Status: **DRAFT — awaiting approval** · 2026-11-24
Inputs: `Velvet_Collab_Developer_Spec.docx`, Flutter mockup `velvet_pitch_app/` (69 Dart files, 15 mock JSON), 5 codebase-mapping + 10 web-research reports (versions verified Nov 2026).

---

## 1. What exists vs. what we build

| Deliverable (spec §2) | Today | Build |
|---|---|---|
| Creator app (Android + iOS) | Flutter UI, mock data, no `ios/` | Wire to API, add iOS, real auth/payments/uploads |
| Brand app (mobile) | Flutter UI, mock data | Wire to API |
| Brand web app | — | `frontend/apps/brand` (Next.js) |
| Admin web panel (RBAC) | — (no admin UI anywhere) | `frontend/apps/admin` (Next.js, separate domain) |
| Backend / API + integrations | — | `backend/` (NestJS API + worker) |
| Cloud infra (AWS / Azure / GCP, user picks) | — | `infra/` (OpenTofu) + `pnpm velvet setup` CLI |

Note: `base.apk` (JoinBrands) and `base (1).apk` (Billo) are **competitor reference apps**, not Velvet Pitch builds.

---

## 2. Repository layout (pnpm 11 + Turborepo monorepo)

```
Velvet Pitch/
├─ backend/                      NestJS 12 · Prisma 7 · Postgres 17 · BullMQ/Valkey
│  ├─ src/main.ts  src/worker.ts  src/instrumentation.ts
│  ├─ src/config/                zod-validated env (contract §6)
│  ├─ src/common/                guards (auth, CASL), interceptors (audit, logging), filters, DTO serializers
│  ├─ src/infra/                 prisma (+encryption ext), queue, cache
│  │  └─ cloud/{storage,kms,mail}/{aws,azure,gcp,local}.ts   picked by CLOUD_PROVIDER
│  ├─ src/modules/               auth · users · creators · brands · admin-rbac · campaigns · applications
│  │                             credits · payments · payouts · invoices · webhooks · kyc · social · trust
│  │                             hashtags · notifications · exports · documents(pdf) · moderation · privacy(DPDP) · audit
│  ├─ src/jobs/                  metrics-poll · token-refresh · trust-nightly · hashtag-refresh · credit-reset
│  │                             payout-cycle · pdf-render · export · notify · retention-sweep · reconcile
│  ├─ prisma/{schema.prisma,migrations,seed.ts}   seed = current mock JSON
│  ├─ templates/{pdf,email}/     invoice, rate card, 5 portfolio templates
│  ├─ test/{unit,e2e}            vitest + testcontainers; BOLA + contact-leak canary suites
│  └─ Dockerfile.api  Dockerfile.worker (Playwright base for PDF)
├─ frontend/
│  ├─ apps/brand/                Next.js 16 · brand web (+ creator-lite later)
│  ├─ apps/admin/                Next.js 16 · Velvet Pitch admin console (own domain, SSO + MFA)
│  └─ packages/{ui,theme,api-client,auth,i18n,config}
├─ packages/shared/              zod schemas, enums, permission keys, money (paise) helpers
├─ velvet_pitch_app/              Flutter app (kept in place; wired to API)
├─ infra/
│  ├─ contract/                  env.schema.json, outputs.md (identical across clouds)
│  ├─ aws/ azure/ gcp/           {bootstrap, modules, stack, envs/{staging,prod}}
│  └─ helm/                      phase 2 (optional BYO Kubernetes)
├─ tools/velvet-cli/              `pnpm velvet setup` (cloud picker + bootstrap)
├─ docker-compose.yml            postgres17, valkey8, minio, mailpit (+ localstack/azurite/fake-gcs profiles)
├─ .github/workflows/            ci.yml, deploy.yml, security.yml
└─ docs/                         PLAN.md, ARCHITECTURE.md, RUNBOOK.md, SETUP.md, API.md
```

---

## 3. Tech stack (pinned majors)

| Layer | Choice | Why |
|---|---|---|
| Runtime | Node 24 LTS, TypeScript | one language web+API+shared types |
| API | NestJS 12 (Fastify adapter), `@nestjs/swagger` → OpenAPI | client codegen for web + Flutter |
| DB | Postgres 17, Prisma 7 (`@prisma/adapter-pg`) | managed on all 3 clouds; client extensions for field encryption |
| Validation | zod 4 + nestjs-zod (shared with web) | single schema source |
| Jobs | BullMQ 6 on Valkey/Redis, `{velvet}` prefix, cluster-aware | portable; same infra as cache/OTP/rate-limit |
| Authz | CASL (`@casl/ability`, `@casl/prisma`) rules in DB + Postgres RLS on PII tables | admins create roles at runtime (spec §7.1) |
| Auth | jose (EdDSA JWT 15m) + rotating opaque refresh w/ reuse detection; argon2id; simplewebauthn + otplib for admin MFA | |
| PDF / Excel | Playwright (worker only) / exceljs (write-only, behind interface) | Indic fonts; streaming |
| Observability | pino + OpenTelemetry (OTLP) → CloudWatch / App Insights / Cloud Trace | vendor-neutral |
| Web | Next.js 16 (standalone), React 19, Tailwind 4, shadcn (Base UI), TanStack Query/Table, react-hook-form, next-intl (en, hi later), Recharts | |
| Web auth | BFF: Next route handlers hold tokens in `__Host-` httpOnly cookies; backend is sole IdP | no duplicate user store |
| Mobile | Flutter **3.44** upgrade + dio/retrofit, riverpod 3, go_router, freezed, flutter_secure_storage, firebase_messaging, razorpay_flutter, sentry_flutter | most current packages need ≥3.44 |
| IaC | OpenTofu ≥1.10 (Terraform-compatible HCL) | MPL license, state encryption |

---

## 4. Cloud targets (operator picks one at setup; India regions)

| Concern | AWS (ap-south-1 / DR ap-south-2) | Azure (Central India / DR South India) | GCP (asia-south1 / DR asia-south2) |
|---|---|---|---|
| API / worker / web | ECS Fargate (ARM) + ALB | Container Apps (+ Jobs) | Cloud Run (+ Jobs, worker pools) |
| Cron | EventBridge Scheduler → ECS task | ACA Jobs (cron in UTC) | Cloud Scheduler → Run Jobs |
| Postgres | RDS PG17 Multi-AZ | PG Flexible Server, zone-redundant HA | Cloud SQL Enterprise HA, private IP |
| Valkey/Redis | ElastiCache Valkey | **Azure Managed Redis** (old Cache for Redis blocked for new) | Memorystore Valkey |
| Storage + CDN | S3 + CloudFront (OAC) | Blob + Front Door | GCS + Cloud CDN + global LB |
| WAF | AWS WAF | Front Door Premium WAF | Cloud Armor |
| Keys / secrets | KMS / Secrets Manager | Key Vault (HSM) | Cloud KMS / Secret Manager |
| Email | SES v2 | Communication Services Email (India data location) | SES cross-cloud or Resend |
| Malware scan (KYC) | GuardDuty Malware Protection S3 | Defender for Storage | ClamAV sidecar |
| CI auth | GitHub OIDC → IAM role | OIDC federated identity | Workload Identity Federation |
| Est. prod / staging (USD/mo) | 500–800 / 120–200 | 1,200–1,750 / 200–350 (Front Door Premium ≈ $330) | 600–850 / 130–180 |

Common to all: FCM HTTP v1 for push; India-only resource locations; backups pinned to India DR region; RPO ≤ 1 h, RTO ≤ 4 h.

---

## 5. Domain design highlights

**Data model** (~45 tables, money in `bigint` paise, all PKs uuid): users, sessions, refresh_tokens, otp_challenges, roles/permissions/role_permissions/user_roles, brands, brand_members, brand_invites, creators, creator_contact (encrypted, isolated), creator_kyc, social_accounts, oauth_tokens, profile_snapshots, portfolio_items, portfolio_templates, lookups (categories, tiers, languages, cities), campaigns, campaign_deliverables, campaign_criteria(+joins), campaign_requests, delegation_rules, applications, application_events, tracked_posts, post_metric_snapshots (partitioned), campaign_metrics_daily, credit_wallets, credit_ledger (append-only), credit_packages, payment_orders, payout_accounts, payout_batches, payouts, agency_fee_rules, invoices, discrepancies, penalties, trust_scores (versioned components), media_hashtags, notifications, moderation_items, user_violations, consent_records, dsr_requests, retention_policies, guardian_consents, security_incidents, webhook_events, audit_log (hash-chained).

**Hard rules enforced in code + tests**
1. **Contact gating (spec §10):** creator email/phone in isolated encrypted table; brand-facing Prisma client with global `omit`; whitelist DTOs; CI test scans every brand OpenAPI schema + e2e canary-value grep on all brand endpoints.
2. **Disintermediation:** free-text detector (Indian mobiles via libphonenumber, emails incl. "at/dot", wa.me/t.me/links, UPI IDs, @handles, number-words EN/HI) on notes, briefs, guidelines, captions → mask or moderation queue + strikes.
3. **Ledger integrity:** credits/payouts append-only, row-locked transactions, idempotency keys, webhook signature + event-id dedupe.
4. **Tenant scoping server-side:** every query via CASL `accessibleBy()`; BOLA e2e suite required in CI.

**Key flows**
- OTP: WhatsApp auth template (MSG91/Gupshup) → SMS fallback (DLT) → email for brands. 5-min TTL, 5 attempts, 3 sends/10 min.
- Applications: credit debit atomic → delegation rules (auto-approve on minEngagement/minFollowers/minTrust) or brand/admin review → shortlist → hand-off to Execution team → content link → tracked post → payout.
- Payments: brands via Razorpay Orders / Payment Links / Smart Collect (NEFT); GST tax invoice generated by Velvet Pitch. Payouts via RazorpayX (contact → fund account → ₹1 penny-drop + name match → payout w/ `X-Payout-Idempotency`), TDS deducted, UTR from webhook, 15–30-day cycle job.
- Discrepancy (spec §8.1): pay creator withheld difference; record penalty = 2 × difference owed to brand (credit note/refund).
- KYC at first payout: PAN verify (+Aadhaar link), DigiLocker/offline e-KYC via vendor (store last-4 only, reject unmasked uploads), penny-drop bank, GSTIN verify.
- Social: Instagram Login API (`instagram_business_basic`, `_manage_insights`), post URL → shortcode → match in `/me/media`; polling 2–3 h (48 h) → 6 h (7 d) → 12–24 h (30 d); YouTube API key for public stats + OAuth for analytics. Hashtag search / Business Discovery via Velvet Pitch-owned IG Business accounts (30 tags / 7 days cap tracked).
- Trust score (0–100) = (0.65 Authenticity + 0.35 Reliability) × freshness; 6 robust-z components vs tier peers; caps for upheld fraud; nightly job; admin explainability + audited overrides. ML (GBM + SHAP) in phase 2 once labels exist.
- Hashtag intel: per-creator lift with empirical-Bayes shrinkage (k=5, n≥3), cohort recommendations (category+tier+language), WoW trending — materialized views refreshed nightly.

**Admin RBAC roles (seeded, editable):** super_admin, brand_onboarding, creator_onboarding, campaign_support, creator_support, creator_approval, execution, finance, compliance (DPDP/KYC). Brand roles: owner, campaign_manager, analyst, finance.

---

## 6. Env-var contract (same keys on every cloud)

Common: `NODE_ENV APP_ENV CLOUD_PROVIDER(aws|azure|gcp|local) LOG_LEVEL PUBLIC_API_URL PUBLIC_WEB_URL PUBLIC_ADMIN_URL CDN_URL DATABASE_URL* REDIS_URL* REDIS_TLS REDIS_CLUSTER QUEUE_PREFIX STORAGE_BUCKET_PUBLIC STORAGE_BUCKET_PRIVATE STORAGE_SIGNED_URL_TTL KMS_KEY_ID EMAIL_PROVIDER EMAIL_FROM JWT_PRIVATE_KEY* RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET* RAZORPAY_WEBHOOK_SECRET* RAZORPAYX_ACCOUNT_NO META_APP_ID META_APP_SECRET* YOUTUBE_API_KEY* OTP_PROVIDER OTP_API_KEY* KYC_PROVIDER KYC_API_KEY* FCM_PROJECT_ID FCM_CREDENTIALS* OTEL_EXPORTER_OTLP_ENDPOINT OTEL_SERVICE_NAME`
Per cloud: AWS `AWS_REGION` · Azure `AZURE_CLIENT_ID AZURE_STORAGE_ACCOUNT AZURE_COMMUNICATION_ENDPOINT` · GCP `GCP_PROJECT_ID GCP_SIGNER_SA_EMAIL` · local `S3_ENDPOINT SMTP_HOST`.
`*` = secret injected by platform secret refs (never in repo/tfvars).

---

## 7. Build phases (each delivered + confirmed before the next)

| # | Phase | Output | Exit criteria |
|---|---|---|---|
| 1 | **Foundation** | monorepo, docker-compose, backend skeleton (config, Prisma full schema + seed from mock JSON, auth OTP/JWT/refresh, CASL RBAC, audit log, cloud adapters local+aws+azure+gcp, OpenAPI), CI lint/test | `docker compose up` → API healthy, login via OTP (console provider), tests green |
| 2 | **Core domain** | creators, brands, team invites, campaigns wizard, applications + credit ledger, delegation/auto-approve, notifications, uploads, contact-guard + moderation | all creator/brand mock screens have real endpoints; leak + BOLA suites pass |
| 3 | **Money & documents** | Razorpay orders/webhooks, RazorpayX payouts, KYC vendor adapter, agency fees, GST invoices (PDF), discrepancy/penalty, Excel/CSV exports, rate card + portfolio PDFs | sandbox payment → credits; payout test-mode → UTR; PDFs render |
| 4 | **Social & intelligence** | IG/YT connect, token refresh, tracked-post polling, snapshots, trust score v1, hashtag lift views, reports aggregates | metrics flow on test accounts; nightly jobs idempotent |
| 5 | **Web frontend** | theme port (10 themes × light/dark), brand app (all brand flows), admin console (creator DB search/filter/export, approvals, campaign support, KYC review, payouts, RBAC editor, audit, DPDP queue) | Playwright e2e per role, axe a11y |
| 6 | **Flutter wiring** | upgrade 3.44, typed models + repositories (mock toggle kept), go_router + deep links, secure storage, FCM, Razorpay, uploads, iOS project, release signing | app runs against staging API on Android + iOS |
| 7 | **Infra & delivery** | OpenTofu stacks aws/azure/gcp, `pnpm velvet setup` CLI, deploy.yml (OIDC, migrate job, smoke test), backups/DR, WAF, monitoring/alerts | fresh staging deploy on each cloud from CLI |
| 8 | **Hardening & compliance** | security CI (gitleaks, Semgrep, CodeQL, Trivy, SBOM, ZAP, MobSF), DPDP features (notices, consent, DSR, retention, minors, breach workflow), load test, runbooks | ASVS L2 self-assessment done; pentest-ready |

---

## 8. Client-side actions (long lead times — start now)

| Item | Lead time | Blocks |
|---|---|---|
| Meta Business Verification + App Review (IG Login, FB Login, Public Content Access) | 3–6 wks | Phase 4 prod |
| Google OAuth verification (YouTube scopes) | 2–6 wks | Phase 4 prod |
| Razorpay KYC + RazorpayX activation (site with T&C/privacy/refund pages) | 1–3 wks | Phase 3 prod |
| WhatsApp Business Account + auth template; TRAI DLT entity/header/templates | 1–2 wks | Go-live OTP |
| KYC vendor contract (Cashfree Secure ID / Signzy / IDfy) + DPA | 1–2 wks | Phase 3 prod |
| AWS SES production access (ap-south-1) if AWS chosen | days | email |
| CA sign-off: principal vs marketplace model (GST base, TDS 194J/194C/194-O/194R, s.393 ITA 2025) | — | invoices/payouts |
| DPDP: grievance officer, privacy notice, retention policy, processor DPAs; CERT-In POC | before May 2027 (maybe earlier) | launch |
| Apple Developer + Play Console accounts, release keystore | days | Phase 6 |

---

## 9. Decisions

| Decision | Recommendation | Status |
|---|---|---|
| **Creator credit purchases** — Play/App Store rules require store billing for in-app digital credits in India | **A chosen:** no paid credits in-app; monthly free credits only; creator monetization via configurable payout commission (`agency_fee_rules` scope=creator_payout). Buy-credits / payment-sheet screens removed or repurposed. Razorpay used for brand payments only. | **DECIDED 2026-11-24** |
| Flutter upgrade 3.38 → 3.44 | Yes | default |
| Two Next apps (brand / admin) vs one | Two (admin isolation) | default |
| Kubernetes/Helm | Phase 2 optional | default |
| Third-party data (Modash etc.) | Not in v1; adapter slot only | default |
| TikTok / X / Moj / Josh | Out of v1 (ban / cost / no API); manual entry + proof | default |

## 10. Risks
- Meta app-review delay → ship manual metric entry + screenshot proof as fallback.
- Azure cost ~2× others (Front Door Premium) → Standard tier option documented.
- DPDP deadline may be pulled to Nov 2026 → privacy features in Phase 8 can move earlier.
- New majors (Nest 12, Prisma 7, Next 16, TS 7) → pin exact versions; fallback to prior major if a lib lags.
- Research notes (sources/URLs): session scratchpad `research/01…10.md` — copy into `docs/research/` on approval.
