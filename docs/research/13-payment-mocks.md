> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 13 — Payment provider emulators (`plugin/payments`)

Status: research + design, 2026-11-24. Scope: Razorpay PG, RazorpayX, Cashfree PG, Cashfree Payouts v2, Cashfree Secure ID (VRS).
Binding constraints: `docs/CONTRACT.md` §10 (every third-party base URL overridable) and §11 (all emulators live in `plugin/`, main project has zero mock code, overlay + transparent modes).

> **Placement:** the service is **`plugin/payments`** (pnpm package `@velvet-plugin/payments`), not `mocks/payments`. It must answer on the **real API paths**, and in transparent mode it is reached as `api.razorpay.com`, `checkout.razorpay.com`, `sandbox.cashfree.com`, `api.cashfree.com`, `payout-gamma.cashfree.com` (plus `sdk.cashfree.com`) through `plugin/gateway`. It routes on the `Host` header.

---

## TL;DR

1. **No usable open-source emulator exists** for any of the five products. The only Razorpay option is a single-author npm package (`@premprakashgupta/razorpay-mock-server`, unofficial, no public repo found) and a hosted Beeceptor stub (not local, stateless). Nothing for Cashfree, RazorpayX or Secure ID.
2. **Official sandboxes** are good for final contract checks but are hard to automate. RazorpayX test payouts **stay `processing` until you move them by hand in the dashboard**, and fund account validation is **not supported in test mode**. Cashfree sandboxes depend on magic account and VPA values (tables below).
3. **Generic tools** (WireMock, Mockoon, Prism, MockServer, Microcks, Hoverfly) fit the request/response part. None of them can do all of the following without heavy extension work: stateful order → payment → refund lifecycles, **HMAC-signed async webhooks** (hex for Razorpay, base64 of `timestamp+body` for Cashfree), the checkout-script shims, and the checkout signature (`HMAC(order_id|payment_id, key_secret)`).
4. **Recommendation:** build `plugin/payments` as a **custom Node 24 + Fastify service in one container**. Implement only the endpoints our adapters call. Use magic values that **mirror the official sandbox test data**, so a flow that passes on the emulator also passes on the real sandbox. Use the published OpenAPI specs (Razorpay `openapi.json`, Cashfree YAML/JSON) **only as response-shape fixtures and as a contract test** (validate emulator responses against them in CI). Do not generate the server from them.

---

## 1. Existing emulators, sandboxes and test data

### 1.1 Open-source mocks found

| Provider | Project | Verdict |
|---|---|---|
| Razorpay | `@premprakashgupta/razorpay-mock-server` (npm, plus `razorpay-mock-client`), `--memory-only` flag, routed through an `x-razorpay-mock-host` header ([pkgstats](https://www.pkgstats.com/pkg:@premprakashgupta/razorpay-mock-server)) | Unofficial, single maintainer, no GitHub repo found. Needs a custom header, which breaks §11 (no mock code in the main project). **Do not depend on it.** |
| Razorpay | Beeceptor "Razorpay mock API", hosted at `razorpay-mock-api.proxy.beeceptor.com` ([beeceptor](https://app.beeceptor.com/mock-server/razorpay-mock-api)) | Hosted SaaS and stateless. Sends no webhooks. Not usable offline or in CI. |
| Razorpay | `razorpay/razorpay-mcp-server` ([docs](https://razorpay.com/docs/mcp-server/local/)) | An MCP server for AI tools that calls the **real** API. It is not an emulator. |
| Cashfree | none. Closest items: `cashfree/cashfree-mcp`, which ships OpenAPI JSON (e.g. `src/openapi/openapi-PO.json`, [glama mirror](https://glama.ai/mcp/servers/@cashfree/cashfree-mcp/blob/3850a6eda213382980c85ed6c76308ea94cf2140/src/openapi/openapi-PO.json)), and `speakeasy-sdks/go-sdk-full` ([GitHub](https://github.com/speakeasy-sdks/go-sdk-full)), which is generated from a Cashfree spec | Useful as **spec sources**, not as emulators. |
| RazorpayX / Secure ID | none found | — |

### 1.2 OpenAPI / Postman availability

- **Razorpay:** an OpenAPI 3.0 document at <https://razorpay.com/openapi.json> (~400 KB). It has schemas for Order, Payment, PaymentLink, Refund, VirtualAccount, BankTransfer, XContact, FundAccount, payouts and more, with server `api.razorpay.com/v1`. Razorpay also has a Public Postman Workspace ([blog](https://razorpay.com/blog/simplifying-your-api-experience-launching-razorpay-public-postman-workspace/)), plus per-product collections for Smart Collect ([link](https://razorpay.com/docs/payments/smart-collect/va-vpa-qr/api/postman-collection)) and RazorpayX ([link](https://axisbank-docs.razorpay.com/api/x/postman-collection/)).
- **Cashfree:** versioned OpenAPI YAML embedded in the docs, e.g. `openapi/payments/v2025-01-01.yaml` and `v2026-01-01.yaml`. Servers are `https://sandbox.cashfree.com/pg` and `https://api.cashfree.com/pg` ([API overview](https://www.cashfree.com/docs/api-reference/payments/overview)). There is no official GitHub spec repo. The JSON copies inside `cashfree-mcp` are the most practical to vendor. The full page index is at <https://www.cashfree.com/docs/llms.txt>.
- **Use in our design:** vendor the relevant fragments into `plugin/payments/specs/`. A CI job (`pnpm --filter @velvet-plugin/payments test:contract`) replays every recorded emulator response through an OpenAPI response validator (e.g. `openapi-response-validator`). Anything Razorpay leaves out of the spec (checkout.js, webhooks) is pinned with hand-written JSON fixtures copied from the docs.

### 1.3 Official sandbox test data (the emulator mirrors these)

**Razorpay PG (test mode)** ([cards](https://razorpay.com/docs/payments/payments/test-card-details/), [UPI](https://razorpay.com/docs/payments/payments/test-upi-details/))

| Kind | Value | Result |
|---|---|---|
| Card success | Visa `4100 2800 0000 1007`, MC `5555 5100 0008 1006`, RuPay `6527 6589 0000 1005` (any CVV, future expiry, OTP of 4–10 digits) | success |
| Card failure (Visa / MC) | `4100280000090000` / `5305620000060000` | `payment_timed_out` |
| | `4100280000080001` / `5305620000050001` | `insufficient_fund` |
| | `4100280000070002` / `5305620000040002` | `payment_cancelled` |
| | `4100280000060003` / `5305620000030003` | `card_declined` |
| | `4100280000030006` / `5305620000000006` | `card_disabled_for_online_payments` |
| | `4100280000010008` / `5305620000080008` | `card_number_invalid` |
| | `4100280000020007` / `5305620000090007` | `gateway_technical_error` |
| | `4100280000000009` / `5305620000070009` | `authentication_failed` |
| International | `5555555555554444`, `5105105105105100`, `4012888888881881` | success |
| UPI | `success@razorpay` / `failure@razorpay` | success / failure (a cancelled payment shows as success in test mode) |
| OTP | fewer than 4 digits | failure |

**RazorpayX (test mode)** ([test mode](https://razorpay.com/docs/x/dashboard/test-mode?preferred-country=IN), [FAV FAQ](https://razorpay.com/docs/x/fund-accounts/faqs))
- Payouts move to `processing` and **stay there until moved by hand in the dashboard**. Live mode moves them on automatically. Webhooks `payout.processed`, `payout.reversed` and others still fire when you move them.
- With a low test balance a payout goes to `queued`.
- **Fund account validation (penny drop) is not supported in test mode.** This is the biggest reason we need an emulator: our KYC bank step can't be exercised against the RazorpayX sandbox.

**Cashfree PG sandbox** ([sandbox data](https://www.cashfree.com/docs/payments/online/resources/sandbox-environment))
- Cards: e.g. Visa `4706131211212123`, MC `5409162669381034`, RuPay `6074825972083818`; expiry `03/2028`, CVV `123`, OTP `111000`.
- UPI: `testsuccess@gocash` (success), `testfailure@gocash` (failure), `testinvalid@gocash` (invalid VPA).
- Netbanking: TEST Bank, code `3333`. Pay-later mobile `8714268343`, OTP `777777`.
- Cashfree also has a payment simulation API ([simulate-payment](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/simulation/simulate-payment.md)).

**Cashfree Payouts sandbox** ([data to test](https://www.cashfree.com/docs/payouts/payouts/integrations/data-to-test.md))

| Account | IFSC | Outcome |
|---|---|---|
| 026291800001191 | YESB0000262 | Success |
| 00011020001772 | HDFC0000001 | Success |
| 1233943142 / 388108022658 | ICIC0000009 | Success |
| 7766671735000 | SBIN0000004 | Success → Reversed |
| 02014457596969 | CITI0000001 | Success → Reversed |
| 2640101002729 | CNRR0002640 | Fail: invalid IFSC |
| 026291800001190 | YESB0000262 | Fail: invalid account |
| 007711000031 | HDFC0000077 | Pending |
| 00224412311300 | YESB0000001 | Pending → Success |
| 7766666351000 | YESB0000001 | Pending → Failure |
| 34978321547298 | KKBK0000001 | 25 s timeout → Success (docs recommend a 10 s client timeout and a 30 s server timeout) |
| VPA `success@upi` / `failure@upi` | — | Success / Failure |

**Cashfree Secure ID** ([VRS test data](https://www.cashfree.com/docs/api-reference/vrs/data-to-test-integration.md))
- PAN valid: `ABCPV1234D`, `XYZPP4321W`, `AZJPG7110R`, `ABCCD8000T`, `XYZHP2000L`, `AAAHU4383C`, `AMJCL2021N`. PAN invalid: `DEFPV0126D`, `TUVPP5678W`, `LMNCD8010T`, `EFGHH2020L`.
- GSTIN valid: `29AAICP2912R1ZR`, `05BBICP2912R1ZR` (plus several listed values that fail the checksum). GSTIN invalid: `29AAIZP2912R1ZR`, `05BBICA2912R1ZR`.
- Bank: same accounts as Payouts. `000100289877623/SBIN0008752` fails at the bank.
- DigiLocker: mobile `9988xxxxxx` → VALID.
- **Any value not listed fails** in the real sandbox.

---

## 2. Generic mock tooling assessment

| Tool | Strengths | Gaps for us |
|---|---|---|
| **WireMock 3.x** | Webhooks are in core since 3.1, with fixed or uniform delay and templated URL, headers and body from `originalRequest` ([docs](https://wiremock.org/docs/webhooks-and-callbacks/)). Good recording and proxying. Docker image available. | JVM. State only through "scenarios" (finite state machines per stub). No documented HMAC helper for webhook templates, so signing needs a Java extension. Lifecycle state (order → paid → refunded) and the checkout UI would need custom extensions in Java. |
| **Mockoon** (CLI + Docker) | JSON environment files, Handlebars templating, "Callbacks" for webhooks ([tutorial](https://mockoon.com/tutorials/simulate-webhooks-and-callbacks/)), data buckets for light state. | No HMAC. Weak cross-entity state. No hosted-page logic. |
| **Prism** (Stoplight) | Serves mocks straight from OpenAPI, validates requests, supports OpenAPI `callbacks` ([blog](https://blog.stoplight.io/mocking-callbacks-openapi-prism)). | Stateless. Signatures impossible. Razorpay's spec is incomplete for X and checkout. |
| **MockServer** | Java or JS expectation API, proxying, verification. | Same stateful and HMAC gaps. Project is in maintenance mode. |
| **Microcks** | OpenAPI and AsyncAPI import, contract testing, `microcks-uber` container. | Heavy (Mongo or Keycloak optional). Webhook support is still a design discussion ([#1039](https://github.com/orgs/microcks/discussions/1039)). Stateless. |
| **Hoverfly** | Capture and simulate, middleware in any language. | Middleware would be our real code anyway. No UI flows. |

**Conclusion.** About 40% of the work is CRUD-shaped and any tool could serve it. The other 60% is lifecycles, signatures, delayed webhooks, checkout shims and an inspector, and every tool would push that into custom extension code in a second language. A ~2–3 kLOC Fastify service is smaller, easier to test, matches our stack (Node 24 / TypeScript, the §11 plugin convention), and can reuse the crypto helper shapes in `backend/src/modules/money/domain/signatures.ts` (re-implemented in `plugin/shared`, never imported from `backend/`). Keep **Prism** as an optional CI-only step that validates the emulator's responses against the vendored specs.

---

## 3. Design: `plugin/payments`

### 3.1 Layout

```
plugin/payments/
  Dockerfile                 # node:24-alpine, single process, EXPOSE 4010
  package.json               # @velvet-plugin/payments (fastify, @fastify/formbody, @fastify/static, @fastify/view, better-sqlite3 | node:sqlite, pino)
  src/
    server.ts                # Fastify bootstrap, host router, admin + UI
    hosts.ts                 # Host header → provider map (transparent + overlay aliases)
    store/                   # Store interface; sqlite.ts (node:sqlite, WAL) + memory.ts
    scenarios/               # magic-value tables + armed-scenario queue
    webhooks/                # outbox, scheduler, signer, delivery w/ retries
    providers/
      razorpay/  (orders, payments, refunds, payment_links, virtual_accounts, checkout)
      razorpayx/ (contacts, fund_accounts, validations, payouts)
      cashfree-pg/ (orders, payments, refunds, links, autocollect)
      cashfree-payout/ (beneficiary, transfers, validation, authorize)
      cashfree-vrs/ (pan, gstin, bank-account, digilocker)
    shims/
      razorpay-checkout.js   # served at checkout.razorpay.com/v1/checkout.js
      cashfree-v3.js         # served at sdk.cashfree.com/js/v3/cashfree.js
    ui/                      # inspector (server-rendered HTML + small vanilla JS, SSE live log)
  specs/                     # vendored OpenAPI fragments + webhook fixtures
  test/                      # vitest: per-endpoint + signature golden tests + contract
```

### 3.2 Routing: Host first, path fallback

Fastify supports `constraints: { host }` natively. Every provider plugin is registered once per host group.

| Provider group | Transparent hosts (via `plugin/gateway`, real TLS through the local CA) | Overlay aliases (compose network aliases) | Path namespace (fallback when Host is unknown, e.g. `localhost:4010`) |
|---|---|---|---|
| Razorpay PG + RazorpayX API | `api.razorpay.com` | `razorpay.plugin.local` | `/v1/*` |
| Razorpay checkout script + hosted pages | `checkout.razorpay.com` | `checkout-razorpay.plugin.local` | `/v1/checkout.js`, `/_checkout/razorpay/*` |
| Cashfree PG / Payout v2 / VRS (sandbox) | `sandbox.cashfree.com` | `cashfree.plugin.local` | `/pg/*`, `/payout/*`, `/verification/*` |
| Cashfree production host (if `CASHFREE_ENV=production` is used locally in transparent mode) | `api.cashfree.com` | — | same as above |
| Cashfree Payouts v1 / v1.2 legacy (authorize, bank validation, UPI validated-payout) | `payout-gamma.cashfree.com` (`payout-api.cashfree.com` for prod) | `cashfree-payout.plugin.local` | `/payout/v1/*`, `/payout/v1.2/*` |
| Cashfree Auto Collect (legacy CAC) | `cac-gamma.cashfree.com` (`cac-api.cashfree.com`) | — | `/cac/v1/*` |
| Cashfree JS SDK | `sdk.cashfree.com` | `sdk-cashfree.plugin.local` | `/js/v3/cashfree.js` |
| Inspector / admin | — | `payments.plugin.local` | `/_admin/*`, `/_ui/*` |

The path namespaces don't collide (`/v1` vs `/pg` vs `/payout` vs `/verification` vs `/cac` vs `/js`), so **one port works with no Host match**. That is what the browser uses when it loads `http://localhost:4010/v1/checkout.js`.

`hosts.ts` reads `PAYMENTS_HOST_MAP` (JSON). The default contains every hostname above. **The gateway must pass the original `Host`** (Caddy `reverse_proxy` keeps it by default). It must also pass `X-Forwarded-Proto`, which the emulator uses to build absolute URLs (link URLs, checkout redirects).

Note the `payout-gamma` vs `sandbox.cashfree.com` split. Current Payouts v2 docs use `sandbox.cashfree.com/payout` for transfers ([standard transfer v2](https://cashfree.com/docs/api-reference/payouts/v2/transfers-v2/standard-transfer-v2)), while the UPI validated-payout flow still documents `payout-gamma.cashfree.com`. Serve both.

### 3.3 Env: backend side (values come from `plugin/env/*.env`, keys are already in `backend/src/config/env.schema.ts`)

| Key (existing) | Overlay value (`plugin/env/local.env`) | Transparent value |
|---|---|---|
| `RAZORPAY_API_BASE` | `http://razorpay.plugin.local:4010` | default `https://api.razorpay.com` |
| `RAZORPAY_CHECKOUT_URL` | `http://localhost:4010/v1/checkout.js` (browser-reachable) | default |
| `CASHFREE_PG_BASE` | `http://cashfree.plugin.local:4010/pg` | default (derived from `CASHFREE_ENV`) |
| `CASHFREE_PAYOUT_BASE` | `http://cashfree.plugin.local:4010/payout` | default |
| `CASHFREE_VERIFICATION_BASE` | `http://cashfree.plugin.local:4010/verification` | default |
| `CASHFREE_SDK_URL` | `http://localhost:4010/js/v3/cashfree.js` | default |
| `RAZORPAY_KEY_ID/SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_*`, `CASHFREE_APP_ID/SECRET_KEY/WEBHOOK_SECRET`, `CASHFREE_PAYOUT_CLIENT_ID/SECRET`, `CASHFREE_PAYOUT_PUBLIC_KEY` | fixed dev values, shared with the emulator through the same env file | same |

**Gap to raise with backend-core:** there is no Cashfree **PG** or **payout** webhook route in `packages/shared/src/api-routes.ts`. Only `webhooks/razorpay`, `webhooks/razorpayx` and `webhooks/kyc/:provider` exist. The emulator config below assumes `webhooks/cashfree` and `webhooks/cashfree-payouts` will be added.

### 3.4 Env: emulator side

```
PORT=4010
PAYMENTS_STORE=sqlite|memory            # default sqlite at /data/payments.db (volume)
PAYMENTS_HOST_MAP={...}                 # optional override
PAYMENTS_PUBLIC_BASE=http://localhost:4010   # for browser-facing URLs in overlay mode
# credentials the emulator accepts (same values the backend uses)
RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
RAZORPAYX_KEY_ID, RAZORPAYX_KEY_SECRET, RAZORPAYX_WEBHOOK_SECRET, RAZORPAYX_ACCOUNT_NO
CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_WEBHOOK_SECRET(defaults to CASHFREE_SECRET_KEY)
CASHFREE_PAYOUT_CLIENT_ID, CASHFREE_PAYOUT_CLIENT_SECRET
# webhook targets (the backend; the dashboard-configured URL in real life)
WH_RAZORPAY_URL=http://backend:8080/v1/webhooks/razorpay
WH_RAZORPAYX_URL=http://backend:8080/v1/webhooks/razorpayx
WH_CASHFREE_PG_URL=http://backend:8080/v1/webhooks/cashfree           # pending route
WH_CASHFREE_PAYOUT_URL=http://backend:8080/v1/webhooks/cashfree-payouts # pending route
WH_KYC_CASHFREE_URL=http://backend:8080/v1/webhooks/kyc/cashfree
WH_DEFAULT_DELAY_MS=1500  WH_RETRY_SCHEDULE=5s,30s,2m,10m,1h  STRICT_AUTH=true
```

`STRICT_AUTH=true` rejects wrong credentials with the provider's real error shape (Razorpay `401 {"error":{"code":"BAD_REQUEST_ERROR","description":"Authentication failed"}}`, Cashfree `401 {"code":"request_failed","type":"authentication_error"}`). This catches misconfigured keys early.

### 3.5 Determinism and scenarios

The main project may not send mock-only headers or fields (§11). Scenarios are therefore picked by **(a) official magic values**, **(b) amount magic values**, or **(c) scenarios armed out-of-band in the inspector or admin API**. They are evaluated in that order. IDs are deterministic when `PAYMENTS_SEED` is set (`order_` + base62 of a seeded counter), so snapshots stay stable.

**Amount magic** (paise / last two digits of the amount in minor units; amounts ending `00` always succeed):

| Last 2 digits (minor units) | Razorpay PG / Cashfree PG | RazorpayX payout / Cashfree transfer | Refund |
|---|---|---|---|
| `00`–`09` | success | processed / SUCCESS | processed |
| `11` | failed `BAD_REQUEST_ERROR` / `payment_failed` | failed (`INSUFFICIENT_BALANCE`-style) | failed |
| `12` | pending 30 s → success | pending → processed | pending → processed |
| `13` | pending 30 s → failed | pending → failed | pending → failed |
| `14` | success, webhook delivered **twice** (idempotency test) | processed then **reversed** after 60 s | processed, duplicate webhook |
| `15` | success, webhooks **out of order** (captured before authorized) | queued (low balance) → processed when balance is topped up in the UI | — |
| `16` | user dropped / dismissed (`PAYMENT_USER_DROPPED_WEBHOOK`) | rejected | — |
| `17` | API returns **500** once, then normal (retry test) | 500 once | 500 once |
| `18` | API **times out** (sleep 35 s) | timeout → success (like CF `34978321547298`) | — |
| `19` | success but **no webhook** (reconciliation-poller test) | processed, no webhook | no webhook |

**ID / data magic** mirrors §1.3 exactly: Razorpay failure cards and `failure@razorpay`; Cashfree `testfailure@gocash`; every Cashfree payout and VRS account, PAN, GSTIN and DigiLocker value. Unknown Cashfree VRS inputs **fail**, as in the real sandbox. Set `LENIENT_VRS=true` to make any well-formed PAN or GSTIN valid. For RazorpayX FAV (penny drop) the emulator reuses the Cashfree bank table plus: account ending `0000` → `invalid`, ending `9999` → `active` with name mismatch (`registered_name: "SOMEONE ELSE"`), anything else → `active` with the contact's name.

**Armed scenarios:** `POST /_admin/scenarios {match:{provider,resource,field?,equals?}, outcome, times:1}`. Example: "next `POST /v1/payouts` → `reversed` after 10 s". They are consumed first-in, first-out and listed in the UI.

### 3.6 Endpoint table (exactly what our adapters need)

Auth: Razorpay uses HTTP Basic `key_id:key_secret`. Cashfree PG and VRS use `x-client-id`, `x-client-secret` and `x-api-version` (PG `2025-01-01`, Payout `2024-01-01`). Cashfree payout may also send `x-cf-signature` (RSA of `clientId.epoch` with `CASHFREE_PAYOUT_PUBLIC_KEY`); the emulator accepts any value and logs whether it was present. Cashfree legacy v1 uses `POST /payout/v1/authorize` → bearer token.

**Razorpay PG** (`api.razorpay.com`)

| Method + path | Behaviour | Webhooks emitted |
|---|---|---|
| POST `/v1/orders` | create `order_…` with status `created`; validate `amount` ≥ 100 and `currency` INR | — |
| GET `/v1/orders/:id` | status `created` / `attempted` / `paid`, `amount_paid`, `amount_due` | — |
| GET `/v1/orders/:id/payments` | collection `{entity:"collection",count,items}` | — |
| GET `/v1/payments/:id` | payment entity (`method`, `status`, `captured`, `order_id`, `vpa`/`card`) | — |
| POST `/v1/payments/:id/capture` | `authorized` → `captured` | `payment.captured` |
| POST `/v1/payments/:id/refund` | `rfnd_…`, speed `normal`/`optimum` | `refund.created` → `refund.processed` / `refund.failed` |
| GET `/v1/refunds/:id`, GET `/v1/payments/:id/refunds` | | — |
| POST `/v1/payment_links` | `plink_…`, `short_url` = `{PUBLIC}/_checkout/razorpay/link/:id` | — |
| GET `/v1/payment_links/:id`, POST `/v1/payment_links/:id/cancel` | statuses `created` / `paid` / `cancelled` / `expired` | `payment_link.paid` (+ `payment.captured`, `order.paid`) |
| POST `/v1/virtual_accounts` | Smart Collect VA with `receivers` (bank_account: account_number `2223330…`, IFSC `RATN0VAAPIS`; or vpa `rpy.xxx@icici`) | — |
| GET `/v1/virtual_accounts/:id`, POST `/v1/virtual_accounts/:id/close`, GET `/v1/virtual_accounts/:id/payments` | | — |
| (UI / admin) POST `/_admin/razorpay/virtual_accounts/:id/credit {amount,mode}` | simulate a NEFT/IMPS/UPI credit | `virtual_account.credited` (+ `payment.captured`) |
| GET `/v1/checkout.js` (host `checkout.razorpay.com`) | serves the shim (§3.8) | — |
| POST `/_checkout/razorpay/pay` | internal endpoint used by the shim: creates and settles a payment from the selected scenario, returns handler payload | `payment.authorized` → `payment.captured` → `order.paid`, or `payment.failed` |

**RazorpayX** (`api.razorpay.com`; same paths namespace, told apart by the X key pair)

| Method + path | Behaviour | Webhooks |
|---|---|---|
| POST `/v1/contacts`, PATCH `/v1/contacts/:id`, GET `/v1/contacts/:id` | `cont_…`; dedupe on identical name+email+contact+type (Razorpay returns the existing contact) | — |
| POST `/v1/fund_accounts`, GET `/v1/fund_accounts/:id`, PATCH (active) | `fa_…`, `account_type` `bank_account` / `vpa` | — |
| POST `/v1/fund_accounts/validations` | `fav_…` status `created` → `completed` after the delay; `results.account_status` `active` / `invalid`, `registered_name` per §3.5 | `fund_account.validation.completed` / `.failed` |
| GET `/v1/fund_accounts/validations/:id` | | — |
| POST `/v1/payouts` | **requires `X-Payout-Idempotency`** (400 if missing). Same key + same body → same payout; same key + different body → 400. Lifecycle `queued`? → `pending` → `processing` → `processed` (`utr`) / `reversed` / `failed`. Checks `account_number === RAZORPAYX_ACCOUNT_NO`. Balance tracked (top-up in UI). | `payout.queued`, `payout.initiated`, `payout.processed` / `payout.reversed` / `payout.failed`, `payout.updated` |
| GET `/v1/payouts/:id`, GET `/v1/payouts?reference_id=`, POST `/v1/payouts/:id/cancel` (queued only) | | `payout.rejected` on cancel |

**Cashfree PG** (`sandbox.cashfree.com` / `api.cashfree.com`, prefix `/pg`)

| Method + path | Behaviour | Webhooks (`x-webhook-version: 2025-01-01`) |
|---|---|---|
| POST `/pg/orders` | returns `cf_order_id`, `order_id`, `order_status:"ACTIVE"`, **`payment_session_id`** (`session_…` random 64 chars), `order_expiry_time` | — |
| GET `/pg/orders/:order_id` | `ACTIVE` / `PAID` / `EXPIRED` / `TERMINATED` | — |
| GET `/pg/orders/:order_id/payments`, GET `/pg/orders/:order_id/payments/:cf_payment_id` | `payment_status` `SUCCESS` / `FAILED` / `PENDING` / `USER_DROPPED` | — |
| POST `/pg/orders/:order_id/refunds`, GET `/pg/orders/:order_id/refunds/:refund_id` | `refund_status` `PENDING` → `SUCCESS` / `CANCELLED` | `REFUND_STATUS_WEBHOOK` |
| POST `/pg/links`, GET `/pg/links/:link_id`, POST `/pg/links/:link_id/cancel`, GET `/pg/links/:link_id/orders` | `link_url` = `{PUBLIC}/_checkout/cashfree/link/:id`, `link_status` `ACTIVE` / `PAID` / `CANCELLED` / `EXPIRED` | `PAYMENT_LINK_EVENT` + `PAYMENT_SUCCESS_WEBHOOK` |
| POST `/pg/orders/sessions` (what the v3 SDK calls for card/UPI pay) | handled by the shim instead; it returns `{action:"custom"}` | — |
| POST `/_checkout/cashfree/pay` | internal, used by the shim | `PAYMENT_SUCCESS_WEBHOOK` / `PAYMENT_FAILED_WEBHOOK` / `PAYMENT_USER_DROPPED_WEBHOOK` |
| GET `/js/v3/cashfree.js` (host `sdk.cashfree.com`) | serves the shim | — |

**Cashfree Auto Collect.** [verify] Our adapter targets the legacy CAC v1 API. Cashfree is moving virtual-account collection under PG, so check which API we call before implementing.

| Method + path | Behaviour | Webhooks |
|---|---|---|
| POST `/cac/v1/authorize` (headers `X-Client-Id`, `X-Client-Secret`) | `{status:"SUCCESS",data:{token,expiry}}` | — |
| POST `/cac/v1/createVA`, GET `/cac/v1/va/:vAccountId`, GET `/cac/v1/payments/:vAccountId` | VA with `accountNumber`, `ifsc` `YESB0CMSNOC` | — |
| (UI) POST `/_admin/cashfree/va/:id/credit` | simulate a credit | `AMOUNT_COLLECTED`, **form-urlencoded**, `signature` = base64(HMAC-SHA256(values sorted by key and concatenated, secret)) |

**Cashfree Payouts v2** (`sandbox.cashfree.com/payout`; v1/v1.2 on `payout-gamma.cashfree.com`)

| Method + path | Behaviour | Webhooks |
|---|---|---|
| POST `/payout/beneficiary` | `beneficiary_id`, `beneficiary_instrument_details{bank_account_number,bank_ifsc,vpa}`, `beneficiary_status:"VERIFIED"`; 409 if same account+IFSC already exists | — |
| GET `/payout/beneficiary?beneficiary_id=` / `?bank_account_number=&bank_ifsc=`, DELETE `/payout/beneficiary?beneficiary_id=` | | — |
| POST `/payout/transfers` | async: `{transfer_id, cf_transfer_id, status:"RECEIVED", status_code:"RECEIVED"}`, outcome from the §1.3 table, then amount magic; duplicate `transfer_id` → 409 | `TRANSFER_ACKNOWLEDGED` → `TRANSFER_SUCCESS` / `TRANSFER_FAILED` / `TRANSFER_REVERSED` / `TRANSFER_REJECTED` |
| GET `/payout/transfers?transfer_id=` / `?cf_transfer_id=` | `status` `PENDING` / `SUCCESS` / `FAILED` / `REVERSED` / `REJECTED`, `transfer_utr` | — |
| GET `/payout/v1/getBalance` / GET `/payout/v1.2/balance` | from emulator ledger | — |
| POST `/payout/v1/authorize` (legacy) | bearer token, 600 s | — |
| GET `/payout/v1.2/validation/bankDetails?bankAccount=&ifsc=&name=&phone=` (legacy BAV) | `{status:"SUCCESS",subCode:"200",data:{nameAtBank,accountExists:"YES"/"NO",amountDeposited,refId}}` | — |

**Cashfree Secure ID / VRS** (`sandbox.cashfree.com/verification`)

| Method + path | Behaviour | Webhooks |
|---|---|---|
| POST `/verification/pan` `{pan,name}` | `{reference_id, pan, valid:true/false, registered_name, name_match_score, name_match_result, pan_status:"VALID"/"INVALID", type:"Individual/Company"}` | — |
| POST `/verification/gstin` `{GSTIN,business_name}` | `{reference_id, GSTIN, valid, legal_name_of_business, gst_in_status:"Active", taxpayer_type, constitution_of_business, date_of_registration, principal_place_address}` | — |
| POST `/verification/bank-account/sync` `{bank_account,ifsc,name,phone}` | `{reference_id, name_at_bank, bank_name, account_status:"VALID"/"INVALID", account_status_code:"ACCOUNT_IS_VALID"/"INVALID_ACCOUNT_FAIL"/"INVALID_IFSC_FAIL", name_match_result}` | — |
| POST `/verification/digilocker` `{verification_id,document_requested[],redirect_url,user_flow}` | `{verification_id, reference_id, url:"{PUBLIC}/_checkout/digilocker/:ref", status:"PENDING", document_requested, redirect_url}`; URL valid for 10 min | — |
| GET `/verification/digilocker?verification_id=` or `?reference_id=` | `PENDING` / `AUTHENTICATED` / `EXPIRED` / `CONSENT_DENIED` | `DIGILOCKER_VERIFICATION_SUCCESS` / `_FAILURE` style events to `WH_KYC_CASHFREE_URL` [verify the exact event names] |
| GET `/verification/digilocker/document/:document_type?verification_id=` | AADHAAR: masked `uid` (`xxxxxxxx1234`), `name`, `dob`, `gender`, `split_address`, `photo_link` (data URL of a placeholder JPEG); PAN: `pan`, `name` | — |
| GET `/_checkout/digilocker/:ref` | fake consent page (Allow / Deny / Expire) → redirects to `redirect_url?verification_id=…` | |
| POST `/verification/api/v1/credentials/verify` | 200 if credentials match | — |

Cross-cutting: `x-request-id` is echoed. Cashfree errors use `{message, code, type}` and Razorpay errors use `{error:{code,description,source,step,reason,metadata,field}}`. Each provider's 4xx validation is copied from the docs for the fields we use.

### 3.7 Webhook engine

- **Outbox in the store.** Every emitted event is a row `(id, provider, target, event, body_raw, headers, due_at, attempts, last_status, delivered_at)`. A 250 ms ticker delivers due rows. Retries follow `WH_RETRY_SCHEDULE` on non-2xx (Cashfree and Hookdeck treat anything other than 200 as failure, redirects included). The body is **serialized once, signed, stored, and sent byte-identical** on every attempt.
- **Signing**
  - Razorpay and RazorpayX: `X-Razorpay-Signature: hex(HMAC_SHA256(raw_body, webhook_secret))`, `X-Razorpay-Event-Id: evt_…`, `Content-Type: application/json`. This matches `verifyRazorpayWebhook` in our backend.
  - Cashfree PG and Payout v2: `x-webhook-timestamp: <epoch ms>`, `x-webhook-signature: base64(HMAC_SHA256(timestamp + raw_body, secret))`, `x-webhook-version`, `x-webhook-attempt`, and for 2026-01-01+ also `x-idempotency-key`. This matches `verifyCashfreeWebhook`. Cashfree's docs show `timestamp.payload` (with a dot) in pseudocode but no separator in the SDK examples ([sig docs](https://www.cashfree.com/docs/payments/online/webhooks/signature-verification), [Hookdeck](https://hookdeck.com/webhooks/platforms/guide-to-cashfree-webhooks-features-and-best-practices)). The emulator uses **no separator** (matches the SDKs and our verifier). Inspector toggle `cashfree.signatureVariant=dot` lets us test our verifier against both.
  - Amounts: keep `"order_amount": 170.00`-style decimals in the raw text. Cashfree warns that re-serializing changes `170.00` to `170` and breaks signatures. The emulator builds bodies with a JSON writer that renders money fields with 2 decimals, which also checks that our backend verifies against the raw bytes.
- **Fault injection** (per event, from the inspector): bad signature, stale timestamp (older than our 24 h tolerance), duplicate, reorder, drop, delay N seconds.

### 3.8 Hosted fake checkout

**Razorpay `checkout.js` shim** (`GET checkout.razorpay.com/v1/checkout.js`):

```js
// public surface identical to the real one: new Razorpay(opts).open(); rzp.on('payment.failed', cb); rzp.close()
window.Razorpay = function (opts) {
  const ev = {}; const self = this;
  this.on = (n, cb) => (ev[n] = cb);
  this.open = () => mountModal({
    title: opts.name, amount: opts.amount, currency: opts.currency, orderId: opts.order_id,
    methods: ['card', 'upi', 'netbanking'],  // free-text inputs accept the magic cards/VPAs from §1.3
    onPay: async (choice) => {
      const r = await fetch(ORIGIN + '/_checkout/razorpay/pay', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: opts.key, order_id: opts.order_id, ...choice }) }).then(x => x.json());
      if (r.ok) {
        // r = { razorpay_payment_id, razorpay_order_id, razorpay_signature = hex HMAC(order_id|payment_id, key_secret) }
        if (opts.callback_url && opts.redirect) return postForm(opts.callback_url, r);
        opts.handler && opts.handler(r);
      } else ev['payment.failed'] && ev['payment.failed']({ error: r.error }); // {code,description,source,step,reason,metadata:{order_id,payment_id}}
    },
    onDismiss: () => opts.modal && opts.modal.ondismiss && opts.modal.ondismiss(),
  });
};
```

- `ORIGIN` is baked into the script at serve time from the request's Host and proto. The modal is a shadow-DOM overlay with big **Pay (success)**, **Fail ▾** (lists every Razorpay error reason) and **Dismiss** buttons, plus an "advanced" tab for card/VPA entry.
- The server looks up `key_secret` by `key` to sign. Unknown key → `BAD_REQUEST_ERROR`.
- Payment Links and Smart Collect pages (`/_checkout/razorpay/link/:id`) reuse the same modal. After paying they redirect to `callback_url` with `razorpay_payment_id`, `razorpay_payment_link_id`, `razorpay_payment_link_reference_id`, `razorpay_payment_link_status` and `razorpay_signature` = hex HMAC(`link_id|reference_id|status|payment_id`, key_secret).

**Cashfree JS SDK v3 shim** (`GET sdk.cashfree.com/js/v3/cashfree.js`):

```js
window.Cashfree = function ({ mode }) {
  return {
    checkout({ paymentSessionId, redirectTarget = '_self', returnUrl }) {
      return new Promise((resolve) => mountModal({
        session: paymentSessionId,               // server resolves → order (amount, order_id, return_url)
        onPay: async (choice) => {
          const r = await post('/_checkout/cashfree/pay', { paymentSessionId, ...choice });
          if (redirectTarget === '_modal') return resolve(r.ok ? { paymentDetails: { paymentMessage: r.message } } : { error: r.error });
          location.href = r.return_url;          // order_meta.return_url with {order_id} substituted
        },
        onDismiss: () => resolve({ error: { code: 'payment_cancelled', message: 'User closed', type: 'user_aborted' } }),
      }));
    },
    create() { /* elements API: not used by us; throws a descriptive error */ },
  };
};
```

The **Flutter app** needs the same flow. Both providers' native SDKs open a webview to the hosted checkout. For local dev the app uses the provider's **web checkout URL** (payment link / session page), served at `/_checkout/*`. If the native SDK can't be redirected, Flutter should take the hosted-page path in debug builds through config only (a base URL), never a mock branch.

### 3.9 Inspector UI and admin API (`/_ui`, `/_admin`, also embedded in `plugin/console`)

- **Requests:** a live table (SSE) with time, host, method, path, provider, status, latency and the credential used. Click a row for the raw request and response plus the matching OpenAPI validation result.
- **Entities:** orders, payments, refunds, links, VAs, contacts, fund accounts, validations, payouts, beneficiaries, transfers, VRS checks, DigiLocker sessions. Each has state-transition buttons (Capture, Fail, Refund, Process, Reverse, Expire, Credit VA).
- **Webhooks:** the outbox with delivery attempts, response code and body. Buttons: **Resend**, **Resend with bad signature**, **Duplicate**, **Fire custom event** (event dropdown + JSON editor pre-filled from fixtures, signed on send).
- **Scenarios:** armed queue, magic-value cheat sheet (§1.3 + §3.5), balance top-up for RazorpayX and Cashfree.
- **Admin API (JSON, for e2e tests):**
  - `GET /_admin/requests?provider=&since=`
  - `GET /_admin/entities/:type/:id`
  - `POST /_admin/entities/:type/:id/transition {to}`
  - `POST /_admin/webhooks/:id/redeliver`
  - `POST /_admin/webhooks/emit {provider,event,entityId,variant?}`
  - `POST /_admin/scenarios`
  - `POST /_admin/clock/advance {ms}` (virtual clock for expiries and delays)
  - `POST /_admin/reset`
  - `GET /_admin/health`

### 3.10 Persistence

A `Store` interface with two drivers. **memory** is the default for CI and vitest. **sqlite** uses built-in `node:sqlite` on Node 24 (no native build; fall back to `better-sqlite3` if needed), WAL mode, file `/data/payments.db`, one generic table `entities(provider, type, id, parent_id, data JSON, created_at, updated_at)` plus `requests` and `webhook_outbox`. Request logs are capped at `REQUEST_LOG_MAX=5000` rows. `POST /_admin/reset` truncates everything. A seed file (`plugin/payments/seed.json`) preloads RazorpayX and Cashfree balances and a couple of contacts and beneficiaries.

### 3.11 Webhook payload examples

Razorpay `payment.captured` (header `X-Razorpay-Signature: <hex>`):

```json
{"entity":"event","account_id":"acc_VelvetLocal0001","event":"payment.captured","contains":["payment"],
 "payload":{"payment":{"entity":{"id":"pay_Q1a2b3c4d5e6f7","entity":"payment","amount":50000,"currency":"INR",
   "status":"captured","order_id":"order_Q1a2b3c4d5e6f0","invoice_id":null,"international":false,"method":"upi",
   "amount_refunded":0,"refund_status":null,"captured":true,"description":"Campaign escrow","vpa":"success@razorpay",
   "email":"brand@example.com","contact":"+919999999999","notes":{"campaign_id":"cmp_123"},"fee":1180,"tax":180,
   "error_code":null,"error_description":null,"acquirer_data":{"rrn":"412345678901"},"created_at":1764000000}}},
 "created_at":1764000002}
```

Razorpay `virtual_account.credited`: `contains:["payment","virtual_account","bank_transfer"]`, `payload.bank_transfer.entity` = `{id:"bt_…",mode:"NEFT",bank_reference:"…",amount,payer_bank_account:{ifsc,account_number,name},virtual_account_id,payment_id}`.

RazorpayX `payout.processed` (signed with `RAZORPAYX_WEBHOOK_SECRET`):

```json
{"entity":"event","account_id":"acc_VelvetLocal0001","event":"payout.processed","contains":["payout"],
 "payload":{"payout":{"entity":{"id":"pout_Q9x8y7w6v5u4t3","entity":"payout","fund_account_id":"fa_Q1z2y3x4w5v6u7",
   "amount":250000,"currency":"INR","notes":{"payout_item_id":"pi_42"},"fees":590,"tax":90,"status":"processed",
   "purpose":"payout","utr":"HDFCN52025112400123456","mode":"IMPS","reference_id":"pi_42","narration":"Velvet Pitch payout",
   "batch_id":null,"status_details":{"description":"Payout is processed and the money has been credited into the beneficiary account.","source":"beneficiary_bank","reason":"payout_processed"},
   "created_at":1764000100}}},
 "created_at":1764000160}
```

`payout.reversed` is the same shape with `status:"reversed"` and `status_details.reason:"beneficiary_bank_rejected"`. `payout.failed` has `status:"failed"`, `utr:null` and `status_details.reason:"bank_account_invalid"` or similar.

Cashfree PG `PAYMENT_SUCCESS_WEBHOOK` (`x-webhook-version: 2025-01-01`, signature base64 over `timestamp+body`):

```json
{"data":{"order":{"order_id":"hc_ord_8f2a","order_amount":500.00,"order_currency":"INR","order_tags":null},
 "payment":{"cf_payment_id":"5114910123456","payment_status":"SUCCESS","payment_amount":500.00,"payment_currency":"INR",
   "payment_message":"Simulated response message","payment_time":"2026-11-24T12:00:05+05:30","bank_reference":"1234567890",
   "auth_id":null,"payment_method":{"upi":{"channel":"collect","upi_id":"testsuccess@gocash"}},"payment_group":"upi"},
 "customer_details":{"customer_name":"Brand Co","customer_id":"usr_12","customer_email":"brand@example.com","customer_phone":"9999999999"},
 "payment_gateway_details":{"gateway_name":"CASHFREE","gateway_order_id":"2191234567","gateway_payment_id":"5114910123456","gateway_settlement":"CASHFREE"},
 "payment_offers":null},
 "event_time":"2026-11-24T12:00:06+05:30","type":"PAYMENT_SUCCESS_WEBHOOK"}
```

`PAYMENT_FAILED_WEBHOOK` has the same shape plus `data.error_details{error_code:"TRANSACTION_DECLINED",error_description,error_reason,error_source:"customer",error_subcode_raw}` and `payment_status:"FAILED"` ([webhook ref](https://www.cashfree.com/docs/api-reference/payments/latest/payments/webhooks.md)).

Cashfree Payouts v2 `TRANSFER_SUCCESS` ([ref](https://www.cashfree.com/docs/api-reference/payouts/v2/webhooks/webhooks-v2.md)):

```json
{"data":{"transfer_id":"pi_42","cf_transfer_id":"123456","status":"SUCCESS","status_code":"SENT_TO_BENEFICIARY",
 "status_description":"Transfer has been successfully processed by the beneficiary bank.",
 "beneficiary_details":{"beneficiary_id":"ben_usr_12","beneficiary_instrument_details":{"bank_account_number":"026291800001191","bank_ifsc":"YESB0000262"}},
 "transfer_amount":2500,"transfer_service_charge":5,"transfer_service_tax":0.9,"transfer_mode":"IMPS",
 "transfer_utr":"TESTR92026112400543116","fundsource_id":"CASHFREE_1","added_on":"2026-11-24T06:30:00Z","updated_on":"2026-11-24T06:31:00Z"},
 "event_time":"2026-11-24T12:01:00","type":"TRANSFER_SUCCESS"}
```

### 3.12 Compose wiring (in `plugin/compose.plugin.yml`)

```yaml
payments:
  build: ./payments
  env_file: [./env/local.env]
  environment: { PORT: "4010", PAYMENTS_STORE: sqlite, PAYMENTS_PUBLIC_BASE: "http://localhost:4010" }
  ports: ["4010:4010"]
  volumes: ["payments-data:/data"]
  networks:
    default:
      aliases: [razorpay.plugin.local, checkout-razorpay.plugin.local, cashfree.plugin.local,
                cashfree-payout.plugin.local, sdk-cashfree.plugin.local, payments.plugin.local]
  healthcheck: { test: ["CMD", "wget", "-qO-", "http://localhost:4010/_admin/health"], interval: 5s }
```

In transparent mode, `plugin/gateway` (Caddy) has one site block per real hostname, all doing `reverse_proxy payments:4010` with the Host header kept. CoreDNS answers those names with the gateway IP. Containers trust the local CA through `NODE_EXTRA_CA_CERTS`. Browsers on the host machine need the CA installed, plus hosts-file or DNS entries for `checkout.razorpay.com` and `sdk.cashfree.com`. Otherwise use overlay mode for browser flows.

### 3.13 Build order (≈ 4–5 dev-days)

1. Skeleton, host router, store, request log, admin reset and health, signature golden tests (vectors computed with our backend helpers' algorithm).
2. Razorpay orders, payments, refunds, checkout shim and webhooks, then payment links and Smart Collect.
3. RazorpayX contacts, FA, FAV, payouts with idempotency, balance and lifecycle.
4. Cashfree PG orders, session, SDK shim, refunds, links, webhooks, then Auto Collect after the API choice is confirmed.
5. Cashfree Payout v2 and legacy authorize/BAV; VRS PAN, GSTIN, bank and DigiLocker with the consent page.
6. Inspector UI, fault injection, contract tests against the vendored specs, `plugin/console` embed.

### 3.14 Risks and open items

- Confirm which Cashfree virtual-account API (legacy CAC v1 vs. the newer PG-based one) and which Payouts host (`sandbox.cashfree.com/payout` vs `payout-gamma`) our adapters target. Serve both until decided.
- Backend is missing Cashfree PG and Payouts webhook routes in `packages/shared/src/api-routes.ts`.
- Exact DigiLocker webhook event names and payload are [verify]. Our KYC flow can poll status instead.
- Mirroring sandbox magic values keeps the emulator honest, but run the **real sandboxes in a weekly CI job**. RazorpayX payouts there need dashboard moves, so that part stays manual.

## Sources

- Razorpay test cards: https://razorpay.com/docs/payments/payments/test-card-details/
- Razorpay test UPI: https://razorpay.com/docs/payments/payments/test-upi-details/
- RazorpayX test mode: https://razorpay.com/docs/x/dashboard/test-mode?preferred-country=IN · FAV FAQ: https://razorpay.com/docs/x/fund-accounts/faqs · FAV API: https://razorpay.com/docs/api/x/account-validation/bank-account
- Razorpay OpenAPI: https://razorpay.com/openapi.json · Postman: https://razorpay.com/blog/simplifying-your-api-experience-launching-razorpay-public-postman-workspace/ · Smart Collect collection: https://razorpay.com/docs/payments/smart-collect/va-vpa-qr/api/postman-collection · RazorpayX collection: https://axisbank-docs.razorpay.com/api/x/postman-collection/
- Razorpay MCP (not a mock): https://razorpay.com/docs/mcp-server/local/ · Beeceptor mock: https://app.beeceptor.com/mock-server/razorpay-mock-api · npm mock: https://www.pkgstats.com/pkg:@premprakashgupta/razorpay-mock-client
- Cashfree PG sandbox data: https://www.cashfree.com/docs/payments/online/resources/sandbox-environment · simulate payment: https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/simulation/simulate-payment.md
- Cashfree PG webhooks: https://www.cashfree.com/docs/api-reference/payments/latest/payments/webhooks.md · signature: https://www.cashfree.com/docs/payments/online/webhooks/signature-verification
- Cashfree Payouts test data: https://www.cashfree.com/docs/payouts/payouts/integrations/data-to-test.md · transfer v2: https://cashfree.com/docs/api-reference/payouts/v2/transfers-v2/standard-transfer-v2 · webhooks v2: https://www.cashfree.com/docs/api-reference/payouts/v2/webhooks/webhooks-v2.md
- Cashfree VRS test data: https://www.cashfree.com/docs/api-reference/vrs/data-to-test-integration.md · endpoints: https://www.cashfree.com/docs/api-reference/vrs/v2/end-point.md · DigiLocker: https://www.cashfree.com/docs/api-reference/vrs/v2/digilocker/create-digilocker-url.md, https://www.cashfree.com/docs/api-reference/vrs/v2/digilocker/get-document-from-digilocker.md
- Cashfree spec sources: https://www.cashfree.com/docs/api-reference/payments/overview · https://www.cashfree.com/docs/llms.txt · cashfree-mcp OpenAPI: https://glama.ai/mcp/servers/@cashfree/cashfree-mcp/blob/3850a6eda213382980c85ed6c76308ea94cf2140/src/openapi/openapi-PO.json · https://github.com/speakeasy-sdks/go-sdk-full
- Hookdeck Cashfree guide: https://hookdeck.com/webhooks/platforms/guide-to-cashfree-webhooks-features-and-best-practices
- WireMock webhooks: https://wiremock.org/docs/webhooks-and-callbacks/ · Mockoon callbacks: https://mockoon.com/tutorials/simulate-webhooks-and-callbacks/ · Prism callbacks: https://blog.stoplight.io/mocking-callbacks-openapi-prism · Microcks webhooks discussion: https://github.com/orgs/microcks/discussions/1039 · Mockoon vs Microcks: https://mockoon.com/compare/microcks/
