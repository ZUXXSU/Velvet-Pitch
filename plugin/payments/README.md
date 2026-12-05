# @velvet-plugin/payments

Local emulator for **Razorpay PG**, **RazorpayX**, **Cashfree PG**, **Cashfree Auto Collect**, **Cashfree Payouts v2** (plus the v1 legacy authorize, balance and bank-validation endpoints) and **Cashfree Secure ID**. It answers on the real API paths with the real auth schemes and error envelopes, so the backend runs its production adapters unchanged (CONTRACT §10, §11).

Node 24, Fastify 5, TypeScript ESM. One process, two ports.

| Port | Purpose |
|---|---|
| `4010` | Provider APIs, checkout shims, hosted checkout pages, DigiLocker consent page |
| `4011` | Inspector UI (`/_ui`) and admin API (`/_admin/*`) |

## Run

```bash
docker compose -f docker-compose.yml -f plugin/compose.plugin.yml up payments
```

Or build the package directly with `npm install && npm run build && npm start` inside `plugin/payments`. The compose fragment for this service is `plugin/payments/compose.fragment.yml`.

Open the inspector at <http://localhost:4011/_ui>.

## Routing: host first, then path

When the `Host` header (or `X-Forwarded-Host`) matches a known name, only that provider's paths are served. Any other host (for example `localhost:4010`) falls back to path routing, and the path namespaces never collide.

| Host group | Hosts | Paths |
|---|---|---|
| Razorpay PG + RazorpayX | `api.razorpay.com`, `razorpay.plugin.local` | `/v1/*` |
| Razorpay checkout | `checkout.razorpay.com`, `checkout-razorpay.plugin.local` | `/v1/checkout.js`, `/v1/checkout/embedded`, `/_checkout/*` |
| Cashfree PG, Payouts v2, Secure ID | `sandbox.cashfree.com`, `api.cashfree.com`, `cashfree.plugin.local` | `/pg/*`, `/payout/*`, `/verification/*`, `/_checkout/*` |
| Cashfree Payouts legacy | `payout-gamma.cashfree.com`, `payout-api.cashfree.com`, `cashfree-payout.plugin.local` | `/payout/v1/*`, `/payout/v1.2/*` |
| Cashfree Auto Collect | `cac-gamma.cashfree.com`, `cac-api.cashfree.com`, `cashfree-autocollect.plugin.local` | `/cac/v1/*` |
| Cashfree JS SDK | `sdk.cashfree.com`, `sdk-cashfree.plugin.local` | `/js/v3/cashfree.js`, `/_checkout/*` |

Override or extend with `PAYMENTS_HOST_MAP` (JSON object `{"host": "group"}`). A gateway in front must keep the original `Host` and send `X-Forwarded-Proto`.

## Backend configuration (overlay mode)

Point the backend's existing keys at the emulator. The main project needs nothing else.

```
RAZORPAY_API_BASE=http://razorpay.plugin.local:4010
RAZORPAY_CHECKOUT_URL=http://localhost:4010/v1/checkout.js
CASHFREE_PG_BASE=http://cashfree.plugin.local:4010/pg
CASHFREE_PAYOUT_BASE=http://cashfree.plugin.local:4010/payout
CASHFREE_VERIFICATION_BASE=http://cashfree.plugin.local:4010/verification
CASHFREE_AUTOCOLLECT_BASE=http://cashfree.plugin.local:4010/cac/v1
CASHFREE_SDK_URL=http://localhost:4010/js/v3/cashfree.js
```

When the backend runs on the host instead of in compose, use `http://localhost:4010` in place of the `*.plugin.local` names.

## Environment

Credentials use the same keys as the backend, so one env file serves both. Defaults are used when a key is unset.

| Key | Default | Meaning |
|---|---|---|
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | `rzp_test_VelvetLocal0001` / `velvet_local_razorpay_secret` | PG Basic auth and checkout signature secret |
| `RAZORPAY_WEBHOOK_SECRET` | `velvet_local_razorpay_webhook_secret` | Signs `/razorpay` webhooks |
| `RAZORPAYX_KEY_ID` / `RAZORPAYX_KEY_SECRET` | Razorpay PG pair | RazorpayX Basic auth |
| `RAZORPAYX_WEBHOOK_SECRET` | `RAZORPAY_WEBHOOK_SECRET` | Signs `/razorpayx` webhooks |
| `RAZORPAYX_ACCOUNT_NO` | `2323230041626905` | Required `account_number` on payouts and validations |
| `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` | `TEST_VELVET_LOCAL_APP_ID` / `cfsk_ma_test_velvet_local_secret` | PG `x-client-id` / `x-client-secret` |
| `CASHFREE_WEBHOOK_SECRET` | `CASHFREE_SECRET_KEY` | Signs `/cashfree` webhooks |
| `CASHFREE_PAYOUT_CLIENT_ID` / `CASHFREE_PAYOUT_CLIENT_SECRET` | `CF_VELVET_LOCAL_PAYOUT_ID` / `cfsk_velvet_local_payout_secret` | Payouts v2 headers and legacy authorize |
| `CASHFREE_VERIFICATION_CLIENT_ID` / `CASHFREE_VERIFICATION_CLIENT_SECRET` | payout pair | Secure ID headers (the payout pair is also accepted) |
| `CASHFREE_AUTOCOLLECT_CLIENT_ID` / `CASHFREE_AUTOCOLLECT_CLIENT_SECRET` | payout pair | Auto Collect authorize; the secret signs `AMOUNT_COLLECTED` |
| `PAYMENTS_PORT` | `4010` | API port (`PORT` also works) |
| `PAYMENTS_ADMIN_PORT` | `4011` | Inspector and admin port |
| `PAYMENTS_HOST` | `0.0.0.0` | Bind address |
| `PAYMENTS_PUBLIC_BASE` | request origin | Browser-facing origin for links, shims and consent pages |
| `PAYMENTS_STORE` | `memory` | `memory` or `sqlite` (built-in `node:sqlite`, WAL) |
| `PAYMENTS_SQLITE_PATH` | `./data/payments.db` | SQLite file |
| `PAYMENTS_SEED_FILE` | unset | JSON seed loaded into an empty store (`seed.json` in the image) |
| `PAYMENTS_SEED` | unset | Makes generated ids deterministic |
| `PAYMENTS_HOST_MAP` | built-in | Extra host to group mappings |
| `PAYMENTS_BACKEND_WEBHOOK_BASE` | `http://backend:8080/v1/webhooks` | Webhooks go to `/razorpay`, `/razorpayx`, `/cashfree`, `/cashfree-payouts`, `/kyc/cashfree` under this base |
| `PAYMENTS_WEBHOOK_URL_RAZORPAY`, `_RAZORPAYX`, `_CASHFREE`, `_CASHFREE_PAYOUTS`, `_KYC_CASHFREE`, `_CASHFREE_AUTOCOLLECT` | derived | Per-channel override (Auto Collect defaults to `/cashfree`) |
| `PAYMENTS_WEBHOOK_RETRY_SCHEDULE` | `5s,30s,2m,10m,1h` | Retry delays after a non-2xx response |
| `PAYMENTS_WEBHOOK_DELAY_MS` | `1500` | Delay before the first delivery |
| `PAYMENTS_LIFECYCLE_STEP_MS` | `2000` | Time between lifecycle steps (processing to processed) |
| `PAYMENTS_PENDING_MS` | `30000` | How long "pending" scenarios stay pending |
| `PAYMENTS_REVERSAL_MS` | `60000` | Processed to reversed delay |
| `PAYMENTS_VALIDATION_DELAY_MS` | `2000` | Penny drop and async bank check completion |
| `PAYMENTS_SETTLEMENT_DELAY_MS` | `86400000` | Razorpay settlement after capture (advance the clock to trigger) |
| `PAYMENTS_TIMEOUT_SLEEP_MS` / `PAYMENTS_PAYOUT_TIMEOUT_SLEEP_MS` | `35000` / `25000` | Sleep for timeout scenarios |
| `PAYMENTS_STRICT_AUTH` | `true` | Reject wrong credentials with the provider's real error |
| `PAYMENTS_LENIENT_VRS` | `false` | Treat any well-formed PAN, GSTIN, bank account or DigiLocker mobile as valid |
| `PAYMENTS_CASHFREE_SIGNATURE_VARIANT` | `plain` | `plain` signs `timestamp+body`, `dot` signs `timestamp.body` |
| `PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT` | `json` | `json` signs `AMOUNT_COLLECTED` like the PG webhooks (what the backend verifies); `form` sends the legacy form-urlencoded callback |
| `PAYMENTS_CASHFREE_PAYOUT_WEBHOOK_SECRET` | payout client secret | Signs `/cashfree-payouts` |
| `PAYMENTS_CASHFREE_KYC_WEBHOOK_SECRET` | verification client secret | Signs `/kyc/cashfree` |
| `PAYMENTS_RAZORPAYX_BALANCE_PAISE` / `PAYMENTS_CASHFREE_PAYOUT_BALANCE_PAISE` | `1000000000` | Opening balances |
| `PAYMENTS_CONSOLE_URL` | unset | Every request, entity, webhook and clock event is POSTed here as `{source, events[]}` |
| `PAYMENTS_REQUEST_LOG_MAX` | `5000` | Request log cap |
| `PAYMENTS_MERCHANT_NAME` | `Velvet Pitch` | Name shown in checkout |
| `PAYMENTS_LOG_LEVEL` | `info` | Log level |

## Endpoints

**Razorpay PG** (Basic `key_id:key_secret`): `POST/GET /v1/orders`, `GET/PATCH /v1/orders/:id`, `GET /v1/orders/:id/payments`, `GET /v1/payments`, `GET/PATCH /v1/payments/:id`, `POST /v1/payments/:id/capture`, `POST /v1/payments/:id/refund` (honours `X-Refund-Idempotency`), `GET /v1/payments/:id/refunds[/:rid]`, `GET /v1/payments/:id/bank_transfer`, `GET /v1/payments/:id/upi_transfer`, `GET /v1/refunds[/:id]`, `POST/GET /v1/payment_links`, `GET/PATCH /v1/payment_links/:id`, `POST /v1/payment_links/:id/cancel`, `POST/GET /v1/virtual_accounts`, `GET/PATCH /v1/virtual_accounts/:id`, `POST /v1/virtual_accounts/:id/close`, `GET /v1/virtual_accounts/:id/payments`, `GET /v1/settlements[/:id]`, `GET /v1/settlements/recon/combined?year=&month=&day=`.

**RazorpayX**: `POST/GET /v1/contacts`, `GET/PATCH /v1/contacts/:id`, `POST/GET /v1/fund_accounts`, `GET/PATCH /v1/fund_accounts/:id`, `POST/GET /v1/fund_accounts/validations[/:id]`, `POST /v1/payouts` (requires `X-Payout-Idempotency`; same key and body replays, a different body is rejected), `GET /v1/payouts?account_number=`, `GET /v1/payouts/:id`, `POST /v1/payouts/:id/cancel|approve|reject`.

**Cashfree PG** (`x-client-id`, `x-client-secret`, `x-api-version`; `x-idempotency-key` replays): `POST /pg/orders` (returns `payment_session_id`), `GET/PATCH /pg/orders/:order_id`, `GET /pg/orders/:order_id/payments[/:cf_payment_id]`, `POST/GET /pg/orders/:order_id/refunds[/:refund_id]`, `POST /pg/links`, `GET /pg/links/:link_id`, `POST /pg/links/:link_id/cancel`, `GET /pg/links/:link_id/orders`, `POST /pg/orders/sessions`.

**Cashfree Auto Collect** (bearer from `POST /cac/v1/authorize`): `createVA`, `va/:vAccountId`, `allVA`, `payments/:vAccountId`, `payments`, `changeVAStatus`, `editVA/:vAccountId`, `verifyToken`.

**Cashfree Payouts v2** (`x-client-id`, `x-client-secret`, `x-api-version: 2024-01-01`; `x-cf-signature` is accepted and logged): `POST/GET/DELETE /payout/beneficiary`, `POST/GET /payout/transfers`, `GET /payout/balances`. Legacy: `POST /payout/v1/authorize`, `POST /payout/v1/verifyToken`, `GET /payout/v1/getBalance`, `GET /payout/v1.2/validation/bankDetails`.

**Cashfree Secure ID**: `POST /verification/pan`, `POST /verification/gstin`, `POST /verification/bank-account/sync`, `POST /verification/bank-account/async`, `GET /verification/bank-account?reference_id=`, `POST /verification/digilocker`, `POST /verification/digilocker/verify-account`, `GET /verification/digilocker?verification_id=|reference_id=`, `GET /verification/digilocker/document/:type`, `POST /verification/api/v1/credentials/verify`.

**Checkout**: `GET /v1/checkout.js` defines `window.Razorpay` (`new Razorpay(opts).open()`, `.on('payment.failed')`, `.close()`, `handler`, `callback_url` + `redirect`, `modal.ondismiss`). `GET /js/v3/cashfree.js` defines `window.Cashfree` (`Cashfree({mode}).checkout({paymentSessionId, redirectTarget, returnUrl})` resolving like the real SDK). Both open the Velvet modal with **Pay**, **Fail** (pick a real failure reason) and **Dismiss**. The Razorpay handler receives `razorpay_payment_id`, `razorpay_order_id` and `razorpay_signature = hex HMAC_SHA256(order_id|payment_id, key_secret)`. Hosted pages: `/_checkout/razorpay/link/:id` (redirects to `callback_url` with the signed link parameters), `/v1/checkout/embedded` (Razorpay hosted checkout form post), `/_checkout/cashfree/session/:payment_session_id`, `/_checkout/cashfree/link/:link_id`, `/_checkout/digilocker/:reference_id` (Allow, Deny, Let it expire).

## Webhooks

Every event is serialised once, signed once, stored in the outbox and sent byte-identical on each retry.

| Channel | Target | Signature |
|---|---|---|
| razorpay | `{base}/razorpay` | `X-Razorpay-Signature: hex(HMAC_SHA256(body, RAZORPAY_WEBHOOK_SECRET))`, `X-Razorpay-Event-Id` |
| razorpayx | `{base}/razorpayx` | same, with the RazorpayX secret |
| cashfree | `{base}/cashfree` | `x-webhook-signature: base64(HMAC_SHA256(timestamp + body))`, `x-webhook-timestamp` (ms), `x-webhook-version: 2025-01-01`, `x-webhook-attempt`, `x-idempotency-key` |
| cashfree_payouts | `{base}/cashfree-payouts` | same scheme, version `2024-01-01` |
| kyc_cashfree | `{base}/kyc/cashfree` | same scheme |
| cashfree_autocollect | `{base}/cashfree` | `PAYMENTS_CASHFREE_AUTOCOLLECT_FORMAT=json` (default): the `cashfree` envelope with `type: AMOUNT_COLLECTED`, signed like Cashfree PG webhooks. `form`: form-urlencoded `AMOUNT_COLLECTED`, `signature = base64(HMAC_SHA256(values sorted by key, concatenated))` |

Cashfree money fields keep two decimals in the raw body (`500.00`). Faults can be armed for the next matching events or applied when resending: `bad_signature`, `stale_timestamp` (25 h old), `duplicate`, `reorder`, `drop`, `delay`.

## Test values

Scenario order: explicit modal choice, then official magic values, then amount suffix, then armed scenarios, then success.

**Amount suffix** (last two digits in paise; `00` to `10` and `20` to `99` are normal):

| Suffix | Payments (Razorpay, Cashfree) | Payouts (RazorpayX, Cashfree) | Refunds |
|---|---|---|---|
| 11 | fail | failed (insufficient funds) | failed |
| 12 | pending 30 s then success | pending then processed | pending then processed |
| 13 | pending 30 s then fail | pending then failed | pending then failed |
| 14 | success, webhook twice | processed then reversed after 60 s | processed, webhook twice |
| 15 | success, webhooks out of order | queued until a balance top-up | normal |
| 16 | user dropped | rejected | normal |
| 17 | order create returns 500 once | 500 once | 500 once |
| 18 | order create sleeps 35 s | sleeps 25 s then success | normal |
| 19 | success, no webhook | processed, no webhook | no webhook |

**Razorpay**: success cards `4100 2800 0000 1007`, `5555 5100 0008 1006`, `6527 6589 0000 1005`; failure cards from the official list (`4100280000090000` timed out, `4100280000080001` insufficient funds, `4100280000070002` cancelled, `4100280000060003` declined, `4100280000030006` disabled, `4100280000010008` invalid number, `4100280000020007` gateway error, `4100280000000009` authentication failed, and the matching `5305…` Mastercards). UPI `success@razorpay` / `failure@razorpay`.

**RazorpayX penny drop**: Cashfree bank table below, account ending `0000` is invalid, ending `9999` is active with `registered_name: SOMEONE ELSE`, anything else is active with the account holder name.

**Cashfree PG**: cards `4706131211212123`, `5409162669381034`, `6074825972083818` (expiry `03/28`, CVV `123`, OTP `111000`); UPI `testsuccess@gocash`, `testfailure@gocash`, `testinvalid@gocash`; netbanking TEST Bank `3333`.

**Cashfree bank accounts** (payouts and bank verification):

| Account | IFSC | Outcome |
|---|---|---|
| 026291800001191 | YESB0000262 | success |
| 00011020001772 | HDFC0000001 | success |
| 1233943142, 388108022658 | ICIC0000009 | success |
| 7766671735000 | SBIN0000004 | success then reversed |
| 02014457596969 | CITI0000001 | success then reversed |
| 2640101002729 | CNRR0002640 | invalid IFSC |
| 026291800001190 | YESB0000262 | invalid account |
| 007711000031 | HDFC0000077 | pending |
| 00224412311300 | YESB0000001 | pending then success |
| 7766666351000 | YESB0000001 | pending then failure |
| 34978321547298 | KKBK0000001 | 25 s timeout then success |
| 000100289877623 | SBIN0008752 | fails at the bank |
| VPA `success@upi` / `failure@upi` | | success / failure |

**Secure ID**: valid PAN `ABCPV1234D`, `XYZPP4321W`, `AZJPG7110R`, `ABCCD8000T`, `XYZHP2000L`, `AAAHU4383C`, `AMJCL2021N`; invalid PAN `DEFPV0126D`, `TUVPP5678W`, `LMNCD8010T`, `EFGHH2020L`; valid GSTIN `29AAICP2912R1ZR`, `05BBICP2912R1ZR`; invalid GSTIN `29AAIZP2912R1ZR`, `05BBICA2912R1ZR`; DigiLocker mobile `9988xxxxxx`. Unlisted values fail, as in the real sandbox, unless `PAYMENTS_LENIENT_VRS=true`.

## Admin API (port 4011)

| Method + path | Purpose |
|---|---|
| `GET /_admin/health` | Health |
| `GET /_admin/config` | Hosts, targets, key ids, settings, transitions, cheat sheet |
| `GET /_admin/requests?provider=&since=&limit=` , `GET /_admin/requests/:id` | Request log |
| `GET /_admin/stream` | Server-sent events (request, entity, webhook, clock, scenario, settings, balance, reset) |
| `GET /_admin/entities`, `GET /_admin/entities/:type?q=`, `GET /_admin/entities/:type/:id` | Entities with their webhooks and transitions |
| `POST /_admin/entities/:type/:id/transition {to, ...args}` | State buttons (capture, fail, refund, process, reverse, expire, credit, authenticate, ...) |
| `GET /_admin/webhooks`, `GET /_admin/webhooks/:id` | Outbox |
| `POST /_admin/webhooks/:id/redeliver {variant}` | `same`, `resign`, `bad_signature`, `stale_timestamp`, `duplicate` |
| `POST /_admin/webhooks/:id/release` | Deliver a dropped or failed event |
| `POST /_admin/webhooks/emit {channel, event, payload? , entityType?, entityId?, faults?}` | Fire a custom signed event |
| `GET/POST /_admin/webhooks/faults`, `DELETE /_admin/webhooks/faults/:id` | Armed delivery faults `{fault, channel?, event?, times, delayMs?}` |
| `GET/POST/DELETE /_admin/scenarios`, `DELETE /_admin/scenarios/:id` | Armed scenario queue `{provider?, resource, field?, equals?, outcome, times, reason?}` |
| `GET /_admin/clock`, `POST /_admin/clock/advance {ms | duration}`, `POST /_admin/clock/reset` | Virtual clock; due transitions and webhooks run immediately |
| `GET/PATCH /_admin/settings` | Runtime settings |
| `GET/POST /_admin/balances {account, amountPaise, mode?}` | Top up or set RazorpayX and Cashfree balances; releases queued payouts |
| `POST /_admin/razorpay/virtual_accounts/:id/credit {amount, mode, payer?}` | Smart Collect credit (`virtual_account.credited`) |
| `POST /_admin/cashfree/va/:id/credit {amount, remitterName?, remitterAccount?, remitterIfsc?}` | Auto Collect credit (`AMOUNT_COLLECTED`) |
| `POST /_admin/razorpay/settle` | Run a settlement now |
| `POST /_admin/reset` | Wipe everything |

Scenario resources: `payment`, `order` (`http500`, `timeout`), `refund`, `payout`, `validation`, `transfer`, `pan`, `gstin`, `bank`. Example:

```bash
curl -X POST localhost:4011/_admin/scenarios -H 'content-type: application/json' \
  -d '{"provider":"razorpayx","resource":"payout","outcome":"reversed","times":1}'
curl -X POST localhost:4011/_admin/clock/advance -H 'content-type: application/json' -d '{"duration":"2m"}'
```

## App stores (Apple App Store Server API, Google Play Developer API)

| Host group | Hosts | Paths |
|---|---|---|
| Apple | `api.storekit.itunes.apple.com`, `api.storekit-sandbox.itunes.apple.com`, `apple-iap.plugin.local` | `GET /inApps/v1/transactions/:id`, `POST /_apple/purchase`, `POST /_apple/notify` |
| Google Play | `androidpublisher.googleapis.com`, `oauth2.googleapis.com`, `google-play.plugin.local` | `POST /token`, `/androidpublisher/v3/applications/:pkg/purchases/products/...`, `/purchases/subscriptionsv2/tokens/:token`, `POST /_google/purchase`, `POST /_google/rtdn` |

- Apple responses are JWS (ES256) signed by the test leaf in `fixtures/app-store`, chained to the test root. The backend pins the root with `APPLE_IAP_ROOT_SHA256`.
- Simulate a device purchase with `POST /_apple/purchase {productId, type?: 'Consumable'|'Auto-Renewable Subscription'}` → `{transactionId, signedTransaction}`. Then call the backend `POST /v1/store/iap/apple/verify`.
- `POST /_apple/notify {transactionId, notificationType: 'REFUND'|'DID_RENEW'|'EXPIRED', url}` posts a signed App Store Server Notification v2 to `url`.
- Google: `POST /_google/purchase {productId, kind: 'product'|'subscription'}` → `{purchaseToken}`. The service-account JWT is accepted at `/token`.
- `POST /_google/rtdn {purchaseToken, notificationType?, voided?, url}` pushes a Pub/Sub-shaped RTDN to `url`. Use `url=http://localhost:8090/v1/webhooks/google/rtdn?token=<GOOGLE_RTDN_TOKEN>`.
- Backend keys are in `plugin/env/local.env`: the `APPLE_IAP_*` and `GOOGLE_PLAY_*` keys, plus `GOOGLE_OAUTH_TOKEN_URL` and `GOOGLE_RTDN_TOKEN`.
