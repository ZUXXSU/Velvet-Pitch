# Velvet Pitch

![license](https://img.shields.io/badge/license-MIT-pink) ![node](https://img.shields.io/badge/node-24-green) ![flutter](https://img.shields.io/badge/flutter-3.38-blue)

Velvet Pitch is a managed influencer marketplace built for India. Brands post paid or barter campaigns, creators apply using free monthly credits, and an operations team runs onboarding, approvals, KYC, payouts, GST invoicing and trust & safety from an admin console. It ships as a NestJS API + worker, two Next.js web apps (brand and admin) served by the API, and a Flutter app for creators and brands on Android and iOS — fully open source.

Repository: https://github.com/H4RD1K-MPD/velvet-pitch

---

## Design

All screens and motion live in Figma: **https://www.figma.com/design/nOieJmZpzrvaHFSxsBbjOK**

| Page | Contents |
|---|---|
| Web screens by section | Brand web and admin console, grouped by feature |
| Mobile screens | Flutter app (creator + brand) |
| Motion · Background Reel | Looping background video |
| Motion · Promo Video | Promo video |

---

## Features

**For brands**
- Post campaigns — paid or barter briefs with budgets, slots, deliverables and deadlines.
- Review applications — shortlist creators by trust score, niche, reach and past delivery.
- Secure messaging — chat with creators while contact details stay protected.
- Brand pages — a public page showcasing your brand and open campaigns.
- Boosts & sponsored — promote campaigns with boosts and sponsored slots.
- Payouts & invoices — pay securely and receive GST tax invoices for every campaign.

**For creators**
- Showcase — a polished profile and media kit.
- Trending & discovery — get discovered through trending creators and campaign feeds.
- Apply & collaborate — apply, chat with brands, deliver on time.
- Gems, credits & rewards — free monthly credits, collectable gems, rewards for premium actions.
- Referrals — invite friends and brands and earn when they join.
- KYC-verified payouts — complete KYC once, get paid straight to your bank.

**Trust & analytics (both sides)**
- Trust scores, reports and moderation; KYC verification before money moves; creator phone numbers and emails are never shared with brands.
- Campaign ROI, page analytics, creator analytics (audience growth, engagement, delivery history) and an earnings ledger.

**For admins**
- RBAC console with Google SSO + mandatory MFA (TOTP / passkeys).
- Onboarding and campaign approvals, KYC review, maker-checker payouts, invoices and credit notes, refunds.
- Trust & safety, moderation, privacy (DPDP) requests, payment-provider switch (Razorpay / Cashfree).

---

## Tech stack & architecture

| Client | Tech | Served from |
|---|---|---|
| Creator + brand mobile app (Android, iOS) | Flutter (`velvet_pitch_app/`) | app stores |
| Brand web app | Next.js 16 static export (`frontend/apps/brand`) | backend at `/` |
| Admin web console (RBAC, SSO + MFA) | Next.js 16 static export (`frontend/apps/admin`) | backend at `/admin` |
| API + worker | NestJS 12, Prisma 7, Postgres 17, BullMQ on Valkey (`backend/`) | one container image per role |

- Single deployable: the backend serves the static exports of both web apps; the same codebase runs as api and as worker.
- Cloud-agnostic adapters for storage, KMS and mail: AWS, Azure or GCP (Indian regions). OpenTofu stacks in `infra/`.
- Cookie auth with CSRF (`__Host-velvet_at` / `__Host-velvet_rt`). Admin MFA is mandatory.
- Two payment providers (Razorpay, Cashfree), switchable by an admin. Apple / Google in-app purchases supported.
- `plugin/` supplies local emulators only; the main project contains no mock code or flags.
- Free monthly credits for creators (no paid credits).

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DECISIONS.md](docs/DECISIONS.md), [docs/CONTRACT.md](docs/CONTRACT.md).

---

## Monorepo map

```
velvet-pitch/
├─ backend/                 NestJS API (src/main.ts) + BullMQ worker (src/worker.ts)
│  ├─ src/config/           env.schema.ts (zod) — every env key and its default
│  ├─ src/modules/          core · marketplace · money · intel · admin · privacy
│  ├─ src/infra/            prisma, crypto, queue, cache, redis, rate-limit, otp, push,
│  │                        cloud/{storage,kms,mail} adapters for aws | azure | gcp
│  ├─ src/web/              static serving of build/web/{brand,admin} + CSP
│  ├─ prisma/schema/        base · marketplace · money · intel · admin · privacy (.prisma)
│  ├─ prisma/sql/           guards + intel materialized views
│  ├─ templates/{pdf,email} invoice, credit note, rate card, portfolio, mail HTML
│  └─ Dockerfile.api / Dockerfile.worker
├─ frontend/
│  ├─ apps/brand/           brand web (static export, served at /)
│  ├─ apps/admin/           admin console (static export, basePath /admin)
│  └─ packages/             ui · theme · api-client · web-auth · i18n · config
├─ packages/shared/         @velvet/shared: zod schemas, enums, permission keys, paise helpers
├─ velvet_pitch_app/        Flutter app (creator + brand), config/{dev,staging,prod}.json
├─ infra/                   OpenTofu: aws/, azure/, gcp/, modules/, contract/
├─ tools/
│  ├─ velvet-cli/           `pnpm velvet setup | deploy | secrets | doctor | destroy`
│  ├─ build-web.mjs         builds both web apps into backend/build/web
│  ├─ e2e/                  Playwright web audits (run-all.mjs)
│  ├─ smoke-backend.mjs     API smoke test;  flows-backend.mjs  live end-to-end flows
│  ├─ assets/ docs/ images/ asset parity, doc link check, logo/icon rendering
├─ plugin/                  local third-party emulators (never shipped)
├─ branding/                logo_vector.svg
├─ docs/                    plan, contract, architecture, setup, runbook, notes
└─ docker-compose.yml       Postgres 17 + Valkey 8 for local dev
```

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 24 (see `.nvmrc`; e.g. `nvm use`) |
| pnpm | 11 |
| PostgreSQL | 17 |
| Valkey / Redis | 7+ |
| Flutter | 3.38 (mobile only) |
| Python 3 + Pillow | image tooling and asset checks (optional) |
| Docker, OpenTofu | optional: compose, container images, cloud provisioning |

---

## Quick start (local, with emulators)

```bash
nvm use                      # Node 24
pnpm install
cp .env.example .env         # then uncomment the "Local development with emulators" block

node plugin/shared/make-gcp-dummy-sa.mjs   # local-only fake Google service-account key
pnpm infra:up                # Postgres + Valkey via docker compose (or run them natively)
node plugin/cloud/dev-emulator/dev-aws-emulator.mjs &   # S3/KMS/mail stand-in on :4566
pnpm plugin:up               # payments, social, messaging, push, KYC emulators + console on :4800

pnpm db:migrate && pnpm db:seed
pnpm build:web
cd backend && pnpm build
pnpm start:local &           # API
pnpm start:worker:local &    # worker
```

| URL (default `PORT=8080`) | What |
|---|---|
| http://localhost:8080/health | Health check |
| http://localhost:8080/ | Brand web |
| http://localhost:8080/admin/ | Admin console |
| http://localhost:8080/docs | Swagger UI (`SWAGGER_ENABLED=true`) |
| http://localhost:4800 | Emulator console |

Emulator ports: payments 4010/4011, social 4600–4608, messaging 4700, push 4710, KYC 4720, cloud stand-in 4566.

**Web dev servers:** `pnpm dev` — each Next dev server rewrites `/v1/*` to `API_DEV_ORIGIN` (e.g. `http://localhost:8080`).

**Demo logins:** `SEED_DEMO=true` creates demo users with `SEED_DEMO_PASSWORD`; the super admin is `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Admin sign-in requires TOTP — set `SEED_ADMIN_TOTP_SECRET` and add it to an authenticator app (no MFA bypass). Account list: [backend/prisma/seed/README.md](backend/prisma/seed/README.md).

---

## Production setup with real services

Every key below is documented inline in [.env.example](.env.example); the full schema is `backend/src/config/env.schema.ts`. Set `NODE_ENV=production`, `APP_ENV=prod` and the `PUBLIC_*_URL` / `CDN_URL` / `WEBAUTHN_*` keys to your domain.

1. **PostgreSQL 17** — managed instance (RDS, Azure Flexible Server, Cloud SQL). Set `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct, for migrations).
2. **Valkey / Redis** — ElastiCache, Azure Cache or Memorystore. `REDIS_URL`, `REDIS_TLS`, `REDIS_CLUSTER`, `REDIS_TLS_CA`, `QUEUE_PREFIX`.
3. **Cloud** — pick `CLOUD_PROVIDER=aws|azure|gcp`.
   - Storage: create a public media bucket behind a CDN and a private KYC bucket → `STORAGE_BUCKET_PUBLIC`, `STORAGE_BUCKET_PRIVATE`, `CDN_URL`.
   - KMS: two keys (PII, KYC) → `KMS_KEY_ID`, `KMS_KYC_KEY_ID`; generate `BLIND_INDEX_KEY`.
   - Mail: SES / Azure Communication Services / Resend / SMTP → `EMAIL_PROVIDER`, `EMAIL_FROM` (+ `EMAIL_API_KEY` or `SMTP_*`).
   - AWS: `AWS_REGION` (+ `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` only if not using IAM roles); leave `*_ENDPOINT` blank. Azure: `AZURE_*`. GCP: `GCP_*`.
   - Or provision everything with OpenTofu via `pnpm velvet setup` (see below).
4. **Auth** — generate `JWT_PRIVATE_KEY`; create Google OAuth clients for sign-in → `GOOGLE_CLIENT_IDS`; set `STAFF_EMAIL_DOMAINS` for admin SSO.
5. **Cashfree payments + payouts** — in the Cashfree merchant dashboard create PG, Payouts, Secure ID (verification) and Auto Collect credentials → `CASHFREE_*`. Register webhooks pointing to your `PUBLIC_API_URL` (webhook routes are listed in [docs/API.md](docs/API.md)) and set `CASHFREE_WEBHOOK_SECRET`. Use `CASHFREE_ENV=sandbox` and the sandbox bases while testing. Razorpay (`RAZORPAY_*`, `RAZORPAYX_*`) is optional.
6. **Social OAuth** — Meta developer app with Instagram API → `META_*`, `INSTAGRAM_*`; Google Cloud project with YouTube Data + Analytics APIs → `YOUTUBE_API_KEY`, `GOOGLE_OAUTH_CLIENT_ID/SECRET`. Add your API callback URLs as redirect URIs, set `SOCIAL_STATE_SECRET` and `APP_SOCIAL_CALLBACK_DEEPLINK`.
7. **SMS / WhatsApp OTP** — MSG91 or Gupshup with DLT-registered sender and templates → `OTP_PROVIDER`, `OTP_API_KEY`, `OTP_SENDER_ID`, `OTP_SMS_TEMPLATE_ID`, `OTP_WHATSAPP_TEMPLATE`.
8. **KYC** — Cashfree Secure ID, Signzy or IDfy → `KYC_PROVIDER`, `KYC_API_KEY`, provider-specific `SIGNZY_*` / `IDFY_*`, webhook secrets.
9. **Push** — Firebase project (`FCM_PROJECT_ID`, `FCM_CREDENTIALS`), APNs key (`APNS_*`), web push VAPID keys (`VAPID_*`).
10. **In-app purchases** — App Store Connect IAP key → `APPLE_IAP_*`; Play Console service account + RTDN → `GOOGLE_PLAY_*`, `GOOGLE_RTDN_TOKEN`.
11. **Invoicing** — `VELVET_LEGAL_NAME`, `VELVET_GSTIN`, `VELVET_PAN`, `VELVET_STATE_CODE`, `VELVET_ADDRESS`, `VELVET_BILLING_EMAIL`.
12. **Build & run**
    ```bash
    pnpm install
    pnpm db:migrate              # prisma migrate deploy + SQL guards/views
    pnpm db:seed                 # super admin (+ demo data if SEED_DEMO=true)
    pnpm build:web               # node tools/build-web.mjs -> backend/build/web
    cd backend && pnpm build
    pnpm start                   # API      (env from the process environment)
    pnpm start:worker            # worker
    ```
13. **Docker images** — `backend/Dockerfile.api` and `backend/Dockerfile.worker` (build context: repo root), e.g. `docker build -f backend/Dockerfile.api -t velvet-api .`.
14. **Deploy CLI** — `pnpm velvet setup | deploy | secrets | doctor | destroy` ([tools/velvet-cli/README.md](tools/velvet-cli/README.md)). It asks for cloud, account, domain and provider IDs and provisions with OpenTofu. See [docs/SETUP.md](docs/SETUP.md) and [docs/RUNBOOK.md](docs/RUNBOOK.md).

---

## Mobile app (Flutter)

```bash
cd velvet_pitch_app
flutter pub get
flutter run --dart-define-from-file=config/dev.json
# or override individual values
flutter run --dart-define=API_BASE_URL=https://app.example.com --dart-define=WEB_BASE_URL=https://app.example.com
```

- `config/{dev,staging,prod}.json` hold `APP_ENV`, `API_BASE_URL`, `WEB_BASE_URL`, `SENTRY_DSN`, `GOOGLE_SERVER_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`.
- Android emulator reaches the host at `10.0.2.2`; on a device use `adb reverse tcp:8080 tcp:8080`.
- **Android:** `flutter build appbundle --release --dart-define-from-file=config/prod.json` (configure your own upload keystore in `android/`).
- **iOS:** open `ios/Runner.xcworkspace` in Xcode, choose your own development team and bundle id under Signing & Capabilities, run `pod install` in `ios/`, then `flutter build ipa --dart-define-from-file=config/prod.json`.
- Add your own `google-services.json` / `GoogleService-Info.plist` for push.

More in [velvet_pitch_app/README.md](velvet_pitch_app/README.md) and [docs/NOTES-flutter.md](docs/NOTES-flutter.md).

---

## Testing

| Suite | Command |
|---|---|
| Everything (turbo) | `pnpm test`, `pnpm typecheck`, `pnpm test:e2e` |
| Backend unit | `cd backend && pnpm test` |
| Backend e2e | `cd backend && pnpm test:e2e` (needs Postgres + Redis) |
| Backend smoke | `node tools/smoke-backend.mjs` (API running) |
| Live flows | `node tools/flows-backend.mjs` (API + emulators running) |
| Frontend | `pnpm -r typecheck`, `pnpm -r test` (vitest) |
| Web audits | `node tools/e2e/run-all.mjs` (Playwright) |
| Flutter | `cd velvet_pitch_app && flutter analyze && flutter test` |
| Emulators | `pnpm -C plugin test` |
| Assets / doc links | `python3 tools/assets/check_assets.py`, `python3 tools/docs/check_links.py` |

Real payment/social/KYC providers, Docker gateway and OpenTofu stacks were not exercised by the maker; see [docs/STATUS.md](docs/STATUS.md) and [docs/KNOWN-GAPS.md](docs/KNOWN-GAPS.md).

---

## Documentation

- [docs/INDEX.md](docs/INDEX.md) — index of every document
- [docs/STATUS.md](docs/STATUS.md) — what is verified and what is not
- [docs/SETUP.md](docs/SETUP.md) — external accounts and setup
- [docs/RUNBOOK.md](docs/RUNBOOK.md) — operations
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/CONTRACT.md](docs/CONTRACT.md), [docs/DECISIONS.md](docs/DECISIONS.md)
- [docs/KNOWN-GAPS.md](docs/KNOWN-GAPS.md) — known gaps
- Brand: [docs/BRAND-ASSETS.md](docs/BRAND-ASSETS.md), [docs/BRAND-COLORS.md](docs/BRAND-COLORS.md); regenerate icons with `python3 tools/images/render_logo_icon.py`

---

## FAQ

- **Why is it so girly?** Because it can be. It is open source and free to copy, so it was kept fun rather than "professional".
- **Why not make it look professional?** Anyone can fork and reskin it in an afternoon. The value is the complete logic — campaigns, payouts, KYC, trust, admin and mobile — not the pink.
- **Is it perfect?** No. Some small UI bits remain; the maker has signed off.
- **Is it really free to copy?** Yes. Copy it, ship it, make it yours.
- **Will it get more updates?** Probably not. Take it from here.

---

## Maker

Built by **Hardik Kolge** — Instagram [@__h4rdik__](https://instagram.com/__h4rdik__) · GitHub [ZUXXSU](https://github.com/ZUXXSU).

Open source and free to copy. Not perfect — some small UI bits remain; the maker has signed off.

## License

MIT (see [LICENSE](LICENSE)).
