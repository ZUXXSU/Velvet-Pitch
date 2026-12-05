> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 11 — "Razorpay-Clone" repo as a local Razorpay stand-in — researched 2026-11-24

Repo: https://github.com/kanishkachaudharyvr-cmyk/Razorpay-Clone (default branch `main`, HEAD `31ed7c4`).
Method: `gh repo view`, `gh api .../git/trees`, commit list, read-only shallow clone into the session scratchpad. Nothing was installed or run. Every file was read or grepped.

## 0. Verdict — NOT SUITABLE (not even with an adapter)
It is a **static marketing-page UI clone** (HTML/CSS/vanilla JS). It has **no server, no HTTP API, no Razorpay-compatible JSON, no checkout.js, no webhooks and no signatures**. Nothing in it can answer a single call our `RazorpayAdapter` makes. An adapter cannot help, because there is no backend for it to adapt to. Its only reusable part would be the look of the fake checkout modal, and our mock checkout page can do without that.
→ **Build our own small mock** (see §6). The work is about the same size as writing a fork from scratch, so forking adds nothing.

## 1. What it is
| Item | Finding |
|---|---|
| Description | "Razorpay-inspired payment gateway clone built to understand payment workflows, UI design… for learning and practice" |
| README | "pixel-perfect **frontend** clone of the Razorpay **landing page**… pure HTML5, Vanilla CSS3, JavaScript" |
| Files | `index.html` (48 KB landing + "checkout simulator"), `dashboard.html` (41 KB fake merchant dashboard), `login.html`, `signup.html`, `hero.svg`, `global-payments.svg`, `razorpay_clone_banner.png` (652 KB), `README.md`, `.github/workflows/static.yml` |
| Languages | HTML 100% (GitHub linguist). No `package.json`, no server code, no Dockerfile, no lockfile |
| License | **None in the repo.** GitHub `licenseInfo: null`, and there is no LICENSE file. The README *says* MIT, but without a license file that claim is legally weak. By default all rights are reserved, so do not vendor any of it |
| Activity | Created 2026-02-09; 10 commits; last push 2026-06-13 (one day's burst of mostly AI-style "redesign" commits); repo metadata updated 2026-06-30. 1 star, 0 forks. Single author (two commit identities, one is "Your Name <…@email.com>") |
| Deployment | GitHub Pages workflow (`actions/checkout@v4`, `configure-pages@v5`, `upload-pages-artifact@v3`, `deploy-pages@v4`, permissions `pages: write`, `id-token: write`). This is standard boilerplate and nothing in it is suspicious |

## 2. HTTP endpoints exposed
**None.** It only serves static files: `/index.html`, `/login.html`, `/signup.html`, `/dashboard.html`, and the assets. There are no `fetch`/XHR/axios calls and no form `action=` targets. The only external references are Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`).

## 3. Razorpay API v1 compatibility matrix
| Our need | In clone? |
|---|---|
| `POST/GET /v1/orders` | ✗ |
| `GET /v1/payments`, `/v1/payments/:id`, `POST /v1/payments/:id/capture` | ✗ |
| `POST /v1/payments/:id/refund`, `/v1/refunds` (+ `X-Refund-Idempotency`) | ✗ |
| `POST /v1/payment_links` / `/v1/invoices` | ✗. In `dashboard.html`, `createPaymentLink()` builds a random `https://rzp.io/l/link_xxxxxx` string in the DOM. It makes no API call and saves nothing |
| `POST /v1/virtual_accounts` (Smart Collect) | ✗ (marketing text only) |
| RazorpayX `/v1/contacts`, `/v1/fund_accounts`, `/v1/fund_accounts/validations`, `/v1/payouts` (+ `X-Payout-Idempotency`) | ✗ |
| Basic auth `key_id:key_secret` | ✗. No auth at all. Login/signup only check the email format and a password of 6 or more characters on the client, then write `merchantEmail` and `merchantName` to `localStorage` |
| Razorpay error envelope `{error:{code,description,source,step,reason,metadata,field}}` | ✗ |

## 4. Checkout behaviour
- There is **no `checkout.js`** and no `window.Razorpay` constructor, so it cannot be loaded through `RAZORPAY_CHECKOUT_URL`.
- The "checkout" is an **in-page modal** on `index.html` and `dashboard.html`. It has Card, UPI and Netbanking tabs. Validation is length-only (card number of 19 characters with spaces, expiry of 5, CVV of 3 or more). It shows a `setTimeout` 1.5 s spinner, then "success", and increments a counter.
- It creates **no `razorpay_payment_id`, `razorpay_order_id` or `razorpay_signature`**, has no `handler` callback, and has no failure path. It always succeeds.

## 5. Webhooks / security
- **Webhooks:** none are sent. There is no `X-Razorpay-Signature` and no `x-razorpay-event-id`.
- **Hardcoded secrets:** none (there are no keys, tokens or `rzp_` strings).
- **Suspicious scripts:** none. All JS is inline, readable UI code, and there are no `eval`, `atob` or cookie calls. The SVGs contain no scripts. There are no dependencies and no install scripts, so there is no supply-chain surface.
- **Minor:** `dashboard.html` inserts the user-typed link description through `innerHTML` and inline `onclick="openCheckoutModal(${amount}, '${desc}')"`. That is self-XSS only and harmless for us. Login is fake (any password works).
- **Docker:** none.

## 6. What we need instead: our own mock (`tools/razorpay-mock`, NestJS or Fastify, roughly 600–900 LOC)
Bring it in through the CONTRACT §10 overrides: `RAZORPAY_API_BASE=http://localhost:4010`, `RAZORPAY_CHECKOUT_URL=http://localhost:4010/v1/checkout.js`, `INTEGRATIONS_MODE=mock` (refused when `APP_ENV=prod`). Store data in memory or SQLite and ship a Dockerfile plus a docker-compose service.
1. **Auth:** Basic `key_id:key_secret` checked against `RAZORPAY_KEY_*` / `RAZORPAYX_KEY_*` from env. Return 401 in Razorpay's error envelope.
2. **PG:** `POST/GET /v1/orders`, `GET /v1/orders/:id/payments`, `GET /v1/payments` (`from`, `to`, `count`, `skip`), `GET /v1/payments/:id`, `POST /v1/payments/:id/capture`, `POST /v1/payments/:id/refund` and `GET /v1/refunds/:id` (honour `X-Refund-Idempotency`), `POST/GET /v1/payment_links` (plus a hosted `/pl/:id` page) and/or `/v1/invoices`, `POST/GET /v1/virtual_accounts`, and `POST /_mock/virtual_accounts/:id/credit` (simulates an NEFT credit).
3. **X:** `POST /v1/contacts`, `POST /v1/fund_accounts`, `POST /v1/fund_accounts/validations` (deterministic `account_status`/`registered_name` derived from the account number), and `POST /v1/payouts` (400 when `X-Payout-Idempotency` is missing; the same key returns the same payout). Support a scripted state path `queued→processing→processed` (with `utr`), or `reversed`/`failed` triggered by magic amounts or account numbers.
4. **checkout.js:** a tiny `window.Razorpay(opts)` with `.open()`, `.on('payment.failed')` and a modal offering Success/Fail buttons. On success it creates `pay_…`, calls `handler({razorpay_payment_id, razorpay_order_id, razorpay_signature})` where the signature is `HMAC_SHA256(order_id|payment_id, key_secret)` in hex, and emits webhooks.
5. **Webhooks:** POST to `WEBHOOK_TARGET` (`/v1/webhooks/razorpay` and `/v1/webhooks/razorpayx`) with the Razorpay envelope `{entity:"event", account_id, event, contains[], payload:{payment:{entity}, order:{entity}…}, created_at}`. Headers are `X-Razorpay-Signature` = hex HMAC_SHA256(raw body, webhook secret) and a unique `x-razorpay-event-id`. Retry with backoff and add `POST /_mock/replay/:eventId` to test dedupe and out-of-order handling. Events to emit: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `payment_link.paid`, `invoice.paid`, `virtual_account.credited`, `payout.queued/processed/reversed/failed/updated`, `fund_account.validation.completed/failed`.
6. **Shapes:** copy entity JSON from the official docs (https://razorpay.com/docs/api/) or from `razorpay-node` typings, with amounts in paise and `created_at` in unix seconds. Add a contract test that runs our adapter against both the mock and Razorpay test mode, so the two cannot quietly drift apart.
- **Off-the-shelf alternative to check before building:** there is no official Razorpay sandbox emulator. Razorpay **test mode** (`rzp_test_…` keys, real API, test cards/UPI) plus a tunnel (ngrok/cloudflared) for webhooks is the highest-fidelity option, and it costs nothing. Use the mock for offline/CI and test mode for pre-release checks. RazorpayX test mode exists too, but payouts only move through scripted states.

## 7. Gaps vs our backend (CONTRACT §9/§10, research 07)
Every one of these is a gap, because the clone implements none of them:
- Capabilities `brand_checkout`, `payment_links`, `virtual_accounts`, `refunds`, `payouts`, `bank_verification`. `kyc_*` belongs to Cashfree and is outside this repo's scope anyway.
- `POST brand/invoices/:id/pay` needs a real `order_id` and `keyId`. `POST brand/payments/verify` needs a valid checkout signature.
- `webhooks/razorpay` and `webhooks/razorpayx` need signed, event-id'd deliveries for both the dedupe path and the forward-only state machine.
- Daily reconciliation needs `GET /v1/payments?from&to` (and settlements).
- Payout idempotency (`X-Payout-Idempotency`, mandatory since Mar 2025) and refund idempotency.
- `ProviderRouter` health checks (`POST admin/integrations/:capability/test`) need a pingable endpoint with auth.
- `GET payments/config` must return a mock checkout script URL, and the clone has no such script.
- Cashfree (PG, Payouts v2, Secure ID) is not covered either. It would need a separate mock (`CASHFREE_*_BASE`).
