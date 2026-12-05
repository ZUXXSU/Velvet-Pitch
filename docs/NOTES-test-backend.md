# Backend hardening and test notes

## Results (fresh DB `velvetpitch`, API on the built `dist/`, plugin emulators running)
- `tsc -p tsconfig.json --noEmit`: 0 errors. `pnpm --filter @velvet/backend build` works (prisma generate, tsc -p tsconfig.build.json, copy-assets) and `node --env-file=../.env --import ./dist/instrumentation.js dist/main.js` boots and answers `/health`.
- Unit (vitest): 12 files, 105/105 (102 before, plus 2 log-redaction/PII-scrub tests and expired Meta signed_request).
- E2E (real Postgres `velvet_test` + Redis db 7, `TEST_DATABASE_URL`/`TEST_REDIS_URL`, `node --env-file=../.env node_modules/vitest/vitest.mjs run --config vitest.e2e.config.ts`): 6 files, 44/44 (34 before, plus `admin-mfa.e2e-spec.ts` 5 and `route-guards.e2e-spec.ts` 5).
- Smoke (`tools/smoke-backend.mjs`, needs `SEED_ADMIN_TOTP_SECRET` and `CREATOR_EMAIL=rahulliving@velvet-demo.test` for the creator OTP part): admin login must return `mfaRequired` with no tokens, mfa token is not an access token, wrong code is rejected, then the existing checks: 76/76 (69 before). 0 creator contact leaks in 19 brand responses.
- Live flows: full run 92/93, the one failure was the push flow script (reject needs a reason); fixed and re-run 6/6. 12 flows, about 96 checks. (`tools/flows-backend.mjs`, library `tools/flows-lib.mjs`, one flow per name via `FLOWS=name,name`): cashfreePg, cashfreeAutoCollect, cashfreePayout, instagram, youtube, googleSignIn, metaWebhooks, kycCashfree, kycSignzy, kycIdfy, push, messaging. Run with `SEED_ADMIN_TOTP_SECRET=<secret in .env> node tools/flows-backend.mjs`. The script resets OTP/rate-limit keys in Redis through `redis-cli` before creator logins (the OTP limits are 5 per 10 minutes per IP and per identifier by design).

## Security work
- Removed the dev MFA bypass in `auth.service.ts` `login()`. Every admin login now returns `{mfaRequired:true, mfaToken, methods, enrollmentRequired?}` and never tokens, in every `APP_ENV`. With no factor enrolled the `mfaToken` only works on `POST auth/mfa/totp/enroll` and `.../enroll/verify` (closed once a factor exists); it is rejected as a bearer token on every other route (tested on `/v1/me`, `/v1/admin/overview`, `/v1/notifications`).
- Dev bootstrap: `SEED_ADMIN_TOTP_SECRET` (base32, 16 to 64 chars) pre-enrols TOTP for the seeded super admin; refused when `APP_ENV=prod`. Documented in `backend/prisma/seed/README.md`, present in `.env` and `.env.example`. Tests log in with `authenticator.generate(secret)` after `POST auth/login`. Demo staff accounts (finance, etc.) have no factor: the flows script enrols them through the enrolment endpoints and keeps the secrets in `/tmp/velvet-flows-state.json`.
- Audit of other dev-only branches (`isDev`, `isProd`, `isProduction`, `APP_ENV`, `NODE_ENV`, secrets, default passwords):
  - `config.isDev`: prisma log levels, pino pretty printing. Harmless, no auth effect.
  - `config.isProd`: HSTS header, whether `openapi.json` is written on boot, prod-only env validation (https only, no private hosts, no `NODE_EXTRA_CA_CERTS`). Fail-closed.
  - `money.config` `isProduction`: PDF template cache only.
  - Earlier removed: dev hardcoded password backdoor in `password.util.ts`.
  - Seed only: `Velvet@12345` default demo password is applied only when `APP_ENV` is dev/test (README), `APP_ENV=prod` never seeds demo data, the super admin password is random when `SEED_ADMIN_PASSWORD` is unset.
  - No other hardcoded secrets, backdoors or auth skips found by grep over `backend/src`.
- Route guards (`route-guards.e2e-spec.ts`, enumerates all 227 controller routes via the Nest `ModulesContainer`): JWT guard is global, so a route is open only with `@Public()`; the test pins the public list to 35 reviewed routes (auth entry points, 5 signed webhooks, Meta webhooks, DigiLocker/social callbacks, health, JWKS, lookups, privacy notice, payments config, brand invite accept), requires a kind or permission on every other route except 7 explicit any-signed-in-user controllers, and calls every non-public route without credentials expecting 401. Every public `auth/*` route must carry an explicit `@AuthThrottle`/`@OtpThrottle` (limits: 10/min auth, 5/10 min OTP).
- Creator PII in brand scope: unchanged DTO whitelisting, covered by both contact-leak e2e suites and the smoke scan (0 leaks).
- Logs: `log-redaction.spec.ts` runs real pino with `REDACT_PATHS`; request serializer already drops query strings and headers. Grepped API and worker logs after the login, KYC, payout, push and messaging flows: no emails, phones, PAN, account numbers, tokens or passwords (one leak found in the OTP fallback warning and fixed).

## Backend bugs found and fixed
- YouTube track-post never polled: submission created the tracked post without `externalMediaId`, the track-post job then updated it without setting it, and `processOne` treated YouTube as Instagram and returned `pending` forever. Fixed in `applications.service.ts` (create) and `metrics.service.ts` (update branch and `processOne` fallback to `videoId`).
- FCM push failed for every notification with a relative deep link: `webpush.fcm_options.link` must be https (real FCM rejects it too). `push.service.ts` now builds an absolute link from `PUBLIC_WEB_URL` and drops the field when it is not https.
- Meta `signed_request` with `expires` in the past or `issued_at` older than 48 h was accepted (data-deletion and deauthorize). Now rejected (400). `signed.spec.ts` updated.
- IDfy could not be selected next to Signzy: a single `KYC_API_BASE` was tied to `KYC_PROVIDER`. Added `SIGNZY_API_BASE` and `IDFY_API_BASE` (fall back to `KYC_API_BASE`), in `money.config.ts`, `env.schema.ts`, `.env`, `.env.example`.
- Seed: demo brand members had no phone, so Cashfree checkout failed with `BILLING_PHONE_REQUIRED`. Seed now gives every brand member a deterministic phone (`demo.people.seed.ts`).
- Admin login bypass (see Security work).
- PII in logs: the MSG91 and Gupshup WhatsApp-to-SMS fallback warning logged the provider error text, which contains the full phone number. Now passed through `scrubPii` (`common/mask.ts`).

## Live flow findings (all verified, details in the flows script)
- Cashfree PG: provider switch with step-up, order, fake checkout pay, signed webhook delivered, invoice paid, replay idempotent, bad signature 401, double pay 409.
- Cashfree payout: provider switch, maker (finance) creates batch, maker cannot release (403), super admin with step-up releases, transfers `paid`, emulator holds transfers.
- Cashfree Auto Collect: virtual account created and credited, `AMOUNT_COLLECTED` webhook delivered, billing summary shows the 12500 paise credit.
- YouTube: Google consent through the emulator, token exchange, channel stats synced, track-post gives metrics. Google sign-in with an emulator idToken: unknown email 404, wrong audience 401, tampered 401, matching creator signs in, second sign-in via googleSub.
- Instagram: consent, callback, account active, track-post gives snapshots and `GET creator/applications/:id/metrics`.
- KYC: Cashfree Secure ID (PAN valid/invalid, GSTIN, bank, signed `kyc_cashfree` webhook accepted, bad signature 401); Signzy and IDfy (PAN, GSTIN, bank pending then settled by the emulator callback; webhooks with good, wrong and missing signature give 2xx, 401, 401).
- Meta: bad-signature deauthorize 400 and account kept, valid deauthorize disconnects, data-deletion returns a confirmation code and the status route answers, expired request rejected.
- Messaging: number ending 1002 (not on WhatsApp) falls back to SMS, normal number gets WhatsApp OTP, forced DLR does not hurt the API. The backend has no DLR routes (`/v1/webhooks/msg91|gupshup|gupshup-sms|meta` give 404); receipts are ignored. Adding receipt ingestion is a feature, not done.
- Push: device registered, admin shortlist creates a notification, FCM emulator holds the message, inbox shows it, device removal works.

## OpenAPI and docs
- `pnpm --filter @velvet/backend openapi:emit` works: 221 operations. Controllers hold 227 routes; the 6 not in OpenAPI are the 5 webhook routes and the DigiLocker callback (excluded on purpose). `docs/API.md` covers all 227 (combined rows such as `approve/reject` and `a · b`); header updated with the count and the new login response.

## Emulator and plugin issues (not edited, plugin is out of scope)
- Social emulator persona emails are `<ig>@example.com` while the seed uses `<handle>@velvet-demo.test`, so Google sign-in cannot reach a seeded creator; the flow signs up the `c_personal` persona (`just.a.personal`) with the persona email instead.
- IDfy emulator bank validation returns the fixed name `VELVET TEST USER` (the backend sends no name), so a settled async check lands in name-mismatch review instead of verified. Signzy returns the submitted name.
- Payments emulator keeps orders in memory: after an emulator restart, backend orders reused within 24 h point to sessions that no longer exist (`payment_session_id_invalid`). Not a backend defect.
- `plugin/env/local.env` has `EMAIL_FROM=Velvet Pitch <no-reply@velvet.local>` unquoted, which breaks `source`. Emulators start with `PORT` set explicitly; `plugin/gateway/token-router/server.mjs` needs `APP_ENV=local` and the two upstream URLs.
- `PAYMENTS_BACKEND_WEBHOOK_BASE`, `MESSAGING_DLR_TARGET`, `KYC_CALLBACK_BASE` and `SOCIAL_BACKEND_WEBHOOK_BASE` must point at port 8090 (root `.env` has them); `local.env` assumes `backend:8080`.

## Open items
- Invoice numbers still use the `HC/` prefix (`invoices.service.ts`, demo money seed); renaming changes the legal numbering series, left for a product decision.
- Integration settings in the DB were switched by the flows (brand_checkout, payouts, virtual_accounts to cashfree, kyc_* and bank_verification to idfy); reset them from the admin integrations page if another default is wanted.
- Demo staff accounts other than the super admin still need first-login TOTP enrolment.
- Static web cookie flow in a real browser was not exercised.
- `pnpm start` does not load `.env` (by design): `node --env-file=../.env --import ./dist/instrumentation.js dist/main.js`. Health is `GET /health`.
