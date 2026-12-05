> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES: plugin stitch (consistency pass)

Scope: `plugin/**` only. Nothing was installed, built, run or tested. Every check below was done by reading `docs/CONTRACT.md` §10 to §13, `backend/src/config/env.schema.ts`, `money.config.ts`, `intel.config.ts` and the adapters under `backend/src/infra` and `backend/src/modules/{money,intel}`. The backend was not edited.

## Fixed in plugin/

### Compose
- `plugin/compose.plugin.yml`: every `include` now sets `project_directory` to the fragment's own folder (`plugin/cloud`, `plugin/payments`, `plugin/social`, `plugin/messaging`, `plugin/push`, `plugin/kyc`). Relative build contexts (`.`, `..`, `./seed`, `./forwarder`), volumes (`./init/aws`, `./certs`, `../shared`, `../../velvet_pitch_app/assets/mock`) and `../env/*` paths in the fragments resolve against that folder. Include `path` entries stay relative to the repo root, because the root `docker-compose.yml` is always the first `-f` file and `scripts/lib.sh` passes `--project-directory`.
- All six fragments are included, each with its override. Service names, aliases, host ports and healthchecks agree between fragments, overrides, Caddyfile upstreams, Corefile, `console/src/config.ts` and the env files (payments 4010/4011, social 4600 to 4608, token router 4609, messaging 4700, push 4710, kyc 4720, console 4800).
- `payments/compose.fragment.yml`: removed the `env_file: ../env/local.env`. It pushed `APP_ENV=dev`, `PORT=8080`, `NODE_ENV=development` and a relative `NODE_EXTRA_CA_CERTS` into the emulator. The payments defaults already equal the `local.env` credentials. Added `PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT` (default `json`).
- `social/compose.fragment.yml`: default `SOCIAL_BACKEND_WEBHOOK_BASE` was `http://api:8080/...` (no such service). Now `http://host.docker.internal:8080/v1/webhooks`, matching `env/compose.env`. With `--app`, `compose.app.env` switches it to `http://backend:8080/v1/webhooks`.
- Webhook target defaults: host mode points at `host.docker.internal:8080`, `--app` mode points at `backend:8080` (`compose.env` and `compose.app.env`). READMEs of kyc, messaging and social no longer mention `api:8080`.

### Env
- `local.env` / `local.docker.env` (regenerated with `scripts/gen-docker-env.sh`):
  - Cashfree bases corrected to the paths the payments router serves: `CASHFREE_PG_BASE=.../pg`, `CASHFREE_PAYOUT_BASE=.../payout`, `CASHFREE_VERIFICATION_BASE=.../verification`. The old `/cashfree/pg` style paths were not routed and returned 404.
  - Added `CASHFREE_AUTOCOLLECT_BASE=http://localhost:4010/cac/v1` (docker: `http://payments:4010/cac/v1`).
  - Added `GOOGLE_REVOKE_URL=http://localhost:4606/revoke` (docker: `http://social:4606/revoke`).
  - Added `CASHFREE_PG_API_VERSION`, `CASHFREE_VERIFICATION_CLIENT_ID/SECRET`, `CASHFREE_AUTOCOLLECT_CLIENT_ID/SECRET` (same values the emulator falls back to).
  - Removed `GOOGLE_OIDC_ISSUER` so it keeps its production default (CONTRACT §13). `GOOGLE_JWKS_URL` stays on social 4607 `/oauth2/v3/certs`; `GOOGLE_TOKEN_URL` stays on the token router 4609.
- `transparent.env`: same added Cashfree credential keys. Base URLs stay unset so the production defaults hit the gateway.
- `cloud/env/{aws,azure,gcp}.env`: added `KMS_KYC_KEY_ID` per cloud (`local.docker.env` carries `alias/velvet-kyc`, which is wrong for Azure and GCP).
- APP_ENV: backend overlays use `APP_ENV=dev`; every emulator gets `APP_ENV=${PLUGIN_APP_ENV:-local}`.

### Emulator and backend contract
Confirmed by reading (path, method, auth headers, response fields, signature):
- Razorpay PG and RazorpayX (`/v1/orders`, `/payments`, `/payment_links`, `/virtual_accounts`, `/contacts`, `/fund_accounts`, `/fund_accounts/validations`, `/payouts`, idempotency headers).
- Cashfree PG (`/pg/orders`, `/orders/:id/payments`, `/refunds`, `/links`), Payouts v2 (`/payout/beneficiary`, `/transfers`), Secure ID (`/verification/pan`, `/gstin`, `/bank-account/sync`, `/digilocker`), Auto Collect (`/cac/v1/authorize`, `createVA`).
- Webhooks: Razorpay/RazorpayX hex HMAC of the raw body, Cashfree base64 HMAC of `timestamp + body` with `x-webhook-timestamp` in ms, per-channel secrets match `webhooks.service.ts`; Meta `signed_request` (form-urlencoded, `base64url(sig).base64url(payload)`, HMAC over the encoded payload, secret `INSTAGRAM_APP_SECRET`); KYC `x-kyc-signature` hex HMAC with `KYC_WEBHOOK_SECRET`.
- Signzy and IDfy paths (`/signzy`, `/signzy/api/v3`, `/idfy`, `/idfy/v3`), MSG91 `/api/v5/flow` and WhatsApp bulk, Gupshup `GatewayAPI/rest` and `wa/api/v1/template/msg`, Resend `/emails`, FCM `/v1/projects/:id/messages:send`, Google JWT-bearer token grant through 4609, YouTube Data/Analytics, Instagram code exchange, long-lived and refresh, Facebook hashtag and Business Discovery, Google consent, `/revoke`, `/oauth2/v3/certs`.

Fixed on the emulator side:
- **Cashfree Auto Collect `AMOUNT_COLLECTED`** was form-urlencoded with a body `signature`; the backend verifies Cashfree webhooks as JSON with `x-webhook-signature` + `x-webhook-timestamp` and reads `type` and `data.vAccountId/referenceId/utr/amount`. New setting `PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT` (`json` default, runtime-patchable through `/_admin/settings`): `json` sends the PG envelope signed with `CASHFREE_WEBHOOK_SECRET`; `form` keeps the legacy format.
- **KYC callbacks** (`kyc/src/callbacks.ts`) now add a `data` object (`request_id`, `reference_id`, `status`, `account_status`, `name_at_bank`) next to the vendor body, because `webhooks.service.ts#kycEvent` reads everything from `body.data`. Without it Signzy DigiLocker and bank callbacks were ignored.
- **Console wiring**: events from payments and social were POSTed to the console root, which had no route, and used a different shape. The console now accepts `POST /`, `/ingest`, `/events`, `/api/events`, expands `{source, events[]}` batches and maps `kind`/`at`/request data into the timeline fields.
- **Console actions for payments and social**: the console expects the shared `/__admin` contract (`scenario`, `snapshot`, `restore`, `clock`). Added to payments: `GET/POST/DELETE /_admin/scenario` (generic `unavailable`, `latency_ms`, `rate_limited`, `auth_invalid`, enforced for every provider API path), `GET /_admin/snapshot`, `POST /_admin/restore`, `POST /_admin/clock {advanceMs|advance|reset}`. Added to social: `GET/POST/DELETE /__admin/scenario` (accepts native preset ids and the generic aliases used by `console/presets.json`), `GET /__admin/snapshot`, `POST /__admin/restore`, and `advanceMs` on `POST /__admin/clock`. `console/src/config.ts` points the scenario list at those endpoints.

### Workspace
- `plugin/pnpm-workspace.yaml` lists every package (`shared`, `payments`, `social`, `messaging`, `push`, `kyc`, `console`, `cloud/seed`, `cloud/forwarder`); package names are `@velvet-plugin/*`. `gateway/token-router` has no `package.json` (plain Node script, built by its Dockerfile).
- `plugin/package.json`: `up`, `down`, `reset`, `doctor`, `gen-ca` kept; `up:transparent` now runs `up.sh full --app --transparent` (matches README); added `up:app` and `env:docker`.
- Dockerfile contexts: payments/social/console/cloud seed and forwarder build from their own folder; messaging/push/kyc build from `plugin/` (`context: ..`, `dockerfile: <svc>/Dockerfile`) and link `@velvet-plugin/shared` through `file:../shared`. These agree with the fragments.

### Comments
No comment tokens remain in `plugin/**` outside `*.md` (scanned `//`, `/* */`, `<!-- -->` and `#` in ts, js, mjs, html, css, sh, yml, env, Dockerfile, Caddyfile and Corefile; only `#!` shebangs). New code added in this pass has none.

## Backend changes needed (not done)
1. `GOOGLE_REVOKE_URL` is read by `IntelConfig` but is missing from `env.schema.ts`, `.env.example` and the `URL_KEYS` prod guard. Add it with default `https://oauth2.googleapis.com/revoke`.
2. Real Cashfree Auto Collect callbacks are form-urlencoded with a `signature` field and an `event` field. `WebhooksService.receive` only accepts signed JSON, so a production `AMOUNT_COLLECTED` callback would be rejected (401) and a form body fails `JSON.parse`. Add a `cashfree-autocollect` receiver (or a form branch on `webhooks/cashfree`) that verifies `base64(HMAC_SHA256(sorted values concatenated, clientSecret))`. Then the emulator can run with `PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT=form`.
3. Meta deauthorize and data-deletion callbacks are form-urlencoded. Register `@fastify/formbody` in `main.ts` (already listed in KNOWN-GAPS §3). The backend also does not reject an old `issued_at`, so the emulator's `expired` variant is accepted with 200 and shows as `fail` in the social inspector.
4. The messaging emulator sends delivery receipts to `${MESSAGING_DLR_TARGET}/msg91|gupshup|gupshup-sms|meta|resend`. The backend has no such routes (404, harmless; the emulator retries per its schedule).
5. Cashfree Auto Collect `createVA` in the emulator requires `email` (as the real API does); `CashfreePgGateway.createVirtualAccount` sends `email` as `undefined` when the customer has none. Either always send a billing email or relax the emulator.
6. `JWT_PRIVATE_KEY` and `BLIND_INDEX_KEY` are required by the schema and are not provided by any plugin env file. Supply them from the root `.env` (host mode) or `.env` mounted through the `backend` service (`--app`).
7. `ConfigService.cashfreePgBase` (used by the CSP in `web/csp.ts`) derives its default from `CASHFREE_ENV`, while the adapters use `MoneyConfig.baseUrls(mode)` with the per-capability `test|live` mode. With the plugin overlay both resolve to the same `CASHFREE_PG_BASE`, but they can diverge in production. Use one source.

## Still open (plugin side)
- Unverified: nothing here has been built. Run `docker compose config` once to confirm the `include` plus `project_directory` combination on your Compose version (needs 2.24 or newer).
- TypeScript versions differ between plugin packages (`payments` ^6.0.0, `social` ^5.8.0, the rest ^5.9.0). Harmless at runtime (Node 24 type stripping or its own `tsc`), align when installing.
- `floci-az` and `floci-gcp` tags remain `latest` (see KNOWN-GAPS §2).
