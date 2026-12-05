> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — money module

Owner: money agent. Code: `backend/src/modules/money/**`, schema `backend/prisma/schema/money.prisma`, seed `backend/prisma/seed/money.seed.ts`, PDF templates `backend/templates/pdf/**`, tests `backend/test/money/**`.

## Actions needed from other agents

| For | Action |
|---|---|
| backend-core | Add deps to `backend/package.json`: `exceljs` (^4.4), `playwright-core` (^1.5x). No Razorpay/Cashfree SDKs are used (plain `fetch`, CONTRACT §10). |
| backend-core | Call `seedMoney(prisma)` from the main seed (`import { seedMoney } from './seed/money.seed.js'`). `IntegrationSettingsService` also inserts missing capability rows on boot (never overwrites). |
| backend-core / admin | Seed permission `integration.manage` for `super_admin` and `finance` (already in `@velvet/shared` permissions). |
| backend-core | `main.ts` must keep `rawBody: true` (webhooks use `@RawBody()`); worker image needs Chromium for Playwright (`PLAYWRIGHT_CHROMIUM_PATH`) and `templates/` copied next to `dist` (or set `TEMPLATES_DIR`). |
| marketplace / admin | When an application becomes `completed`, call `PayoutsService.onApplicationCompleted({ applicationId, agreedRatePaise?, liveAt? })` or enqueue queue `payouts`, job `create-payout` (alias `application-completed`) with `{ applicationId }`. Idempotent per `applicationId` (unique). |
| marketplace | `Creator.kycStatus` is written by `KycService` (mirror of `creator_kyc.status`). |
| web / flutter | Checkout: `GET /v1/payments/config` → `{ brandCheckout: { enabled, provider, keyId?, mode, scriptUrl, cashfreeMode? } }`; load `scriptUrl`. `POST brand/invoices/:id/pay` → `{ provider, orderId, amountPaise, currency, invoiceId, invoiceNumber, mode, razorpay?: {keyId, orderId, name, description, prefill}, cashfree?: {paymentSessionId, mode} }` (also legacy `razorpayOrderId`, `keyId`). Verify with `POST brand/payments/verify {provider, orderId, paymentId?, signature?}` (legacy `razorpay*` field names accepted) → `{ status: paid|processing|failed, provider, orderId, invoiceId }`. |
| web / flutter | DigiLocker: `POST creator/kyc/aadhaar/digilocker` → `{redirectUrl}`; vendor redirects to `GET /v1/kyc/digilocker/callback?state=…`, which redirects to `${PUBLIC_WEB_URL}/kyc/?digilocker=success|pending|failed`. |

## Endpoints implemented (all under `/v1`)
- Public: `GET payments/config` · `POST webhooks/razorpay|razorpayx|cashfree|cashfree-payouts` · `POST webhooks/kyc/:provider` (`cashfree|signzy|idfy`) · `GET kyc/digilocker/callback`.
- Brand (`billing.read`): `GET brand/billing/summary` · `GET brand/invoices` · `POST brand/invoices/:id/pay` (owner/finance only) · `POST brand/payments/verify`.
- Creator: `GET creator/kyc` · `PUT creator/kyc/pan` · `POST creator/kyc/aadhaar/digilocker` · `PUT creator/kyc/documents/:type {key}` · `PUT creator/kyc/bank` · `PUT creator/kyc/gst` · `POST creator/kyc/submit` · `GET creator/payouts` · `GET|POST creator/invoices` · `POST creator/invoices/:id/pdf` · `POST creator/rate-cards` · `POST creator/portfolio/export`.
- Exports: `POST exports` (brand_member or admin; scope-based permission check inside).
- Admin: `GET|PUT admin/fee-rules` (`fee_rule.manage`) · `GET admin/payouts` · `POST admin/payouts/:id/retry` (step-up, `payout.release`) · `GET|POST admin/payout-batches` · `POST admin/payout-batches/:id/release` (step-up, `payout.release`, maker-checker) · `GET|POST admin/discrepancies` · `POST admin/discrepancies/:id/resolve|waive` · `GET admin/kyc` · `GET admin/kyc/:creatorId` · `POST admin/kyc/:creatorId/documents/:type/view-url` (step-up, `kyc.view_document`, 60 s URL, audit `kyc.document.view`) · `POST admin/kyc/:creatorId/approve|reject` · `GET admin/integrations` · `PUT admin/integrations/:capability` (step-up, `integration.manage`, audited) · `POST admin/integrations/:capability/test`.
- Admin extras (not in contract §3, owned here): `GET|POST admin/invoices` (`invoice.read` / `invoice.manage`, POST `{campaignId}` generates the GST invoice) · `POST admin/invoices/:id/void|credit-notes|pdf` · `POST admin/brands/:brandId/payment-links` · `POST admin/brands/:brandId/virtual-account` · `GET admin/brands/:brandId/billing` · `POST admin/penalties/:id/refund` (step-up).

## Providers (CONTRACT §9–§11)
- Adapters (real only, no fakes): `razorpay` PG (Orders, Payment Links, Smart Collect VA, Refunds with `X-Refund-Idempotency`), `razorpayx` (contacts → fund accounts → ₹1 validation → payouts with `X-Payout-Idempotency`), `cashfree` PG (API version `CASHFREE_PG_API_VERSION`, default `2025-01-01`; orders → `payment_session_id`, order-status verify, links, refunds, Auto Collect VA), Cashfree Payouts v2 (beneficiary, transfers, status; `x-cf-signature` from `CASHFREE_PAYOUT_PUBLIC_KEY`), Cashfree Secure ID (PAN + Aadhaar seeding, GSTIN, DigiLocker, bank sync), Signzy, IDfy.
- `ProviderRouter.for(capability)` → primary then fallback; only configured providers are selectable (Razorpay `rzp_live_`/`rzp_test_` keys must match the setting's mode). Outage errors (network/timeout/429/5xx) fall back; payouts never fall back mid-transfer (provider chosen when the batch is released and stored on the batch + each payout).
- Every record stores `provider` + refs (`payment_orders`, `payouts`, `payout_accounts.provider_refs`, `virtual_accounts`, `kyc_documents`, `kyc_verifications`), so webhooks and reconciliation use the original provider after a switch.
- `integration_settings` cached in-process (5 s) + Redis (60 s); updates delete the key and publish an invalidation message.
- Signzy and IDfy endpoint paths live in `SIGNZY_PATHS` / `IDFY_TASKS`; confirm them against the contracted product list during vendor onboarding.

## Env keys (all optional per provider; secrets via secret store)
`RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET RAZORPAYX_ACCOUNT_NO RAZORPAYX_KEY_ID RAZORPAYX_KEY_SECRET RAZORPAYX_WEBHOOK_SECRET CASHFREE_ENV CASHFREE_APP_ID CASHFREE_SECRET_KEY CASHFREE_WEBHOOK_SECRET CASHFREE_PG_API_VERSION CASHFREE_PAYOUT_CLIENT_ID CASHFREE_PAYOUT_CLIENT_SECRET CASHFREE_PAYOUT_PUBLIC_KEY CASHFREE_VERIFICATION_CLIENT_ID CASHFREE_VERIFICATION_CLIENT_SECRET CASHFREE_AUTOCOLLECT_CLIENT_ID CASHFREE_AUTOCOLLECT_CLIENT_SECRET KYC_PROVIDER KYC_API_KEY KYC_WEBHOOK_SECRET SIGNZY_API_KEY IDFY_ACCOUNT_ID IDFY_API_KEY`

Base URLs (CONTRACT §10; defaults = real URLs, sandbox chosen when the capability mode is `test`):
`RAZORPAY_API_BASE` (https://api.razorpay.com) · `RAZORPAY_CHECKOUT_URL` (https://checkout.razorpay.com/v1/checkout.js) · `CASHFREE_PG_BASE` (https://api.cashfree.com/pg | https://sandbox.cashfree.com/pg) · `CASHFREE_PAYOUT_BASE` (https://api.cashfree.com/payout | https://sandbox.cashfree.com/payout) · `CASHFREE_VERIFICATION_BASE` (https://api.cashfree.com/verification | https://sandbox.cashfree.com/verification) · `CASHFREE_AUTOCOLLECT_BASE` (https://cac-api.cashfree.com/cac/v1 | https://cac-gamma.cashfree.com/cac/v1) · `CASHFREE_SDK_URL` (https://sdk.cashfree.com/js/v3/cashfree.js) · `KYC_API_BASE` (applies to the vendor named by `KYC_PROVIDER`: Signzy https://api.signzy.app/api/v3 | preproduction, IDfy https://eve.idfy.com/v3).

Business rules: `PAYOUT_CYCLE_DAYS` (21, clamped 15–30) · `PAYOUT_MAKER_CHECKER` (true) · `KYC_REQUIRE_AADHAAR` (true) · `KYC_AUTO_APPROVE` (false) · `INVOICE_MODEL` (`principal` = GST on full campaign value; `agent` = creator fees as non-taxable reimbursements) · `INVOICE_SAC` (998361) · `INVOICE_DUE_DAYS` (15) · `INVOICE_PREFIX` (VP) · `VELVET_LEGAL_NAME VELVET_GSTIN VELVET_PAN VELVET_STATE_CODE VELVET_ADDRESS VELVET_BILLING_EMAIL` · `PLAYWRIGHT_CHROMIUM_PATH` · `TEMPLATES_DIR`.

## Webhook signatures
- Razorpay / RazorpayX: hex HMAC-SHA256(raw body, webhook secret), `timingSafeEqual`; dedupe on `x-razorpay-event-id`.
- Cashfree PG / Payouts / Secure ID: base64 HMAC-SHA256(`x-webhook-timestamp` + raw body, no separator); replay window 24 h. PG uses `CASHFREE_WEBHOOK_SECRET` (falls back to `CASHFREE_SECRET_KEY`), payouts use the payout client secret, Secure ID uses the verification client secret. Dedupe on `x-idempotency-key`, else the SHA-256 of the body.
- Signzy / IDfy: hex HMAC-SHA256(raw body, `KYC_WEBHOOK_SECRET`) in `x-webhook-signature` or `x-signature`.
- `webhook_events (provider, event_id)` is unique; failed events return 500 so the provider retries; processed or ignored duplicates return 200. All status writes are forward-only (`domain/state-machines.ts`).

## Money rules
- Fee rules are versioned rows (`effective_to` closes the old row) with optional per-brand overrides: paid agency fee 12–14 % (default 13 %); barter 8–15 % of declared product value or a flat fee per creator above `minProductValuePaise`; creator payout commission default 10 %; GST 18 % plus SAC; TDS 194J 10 %, 20 % for an inoperative or missing PAN, ₹50k FY threshold with catch-up when the threshold is crossed.
- TDS is estimated when the payout is created and finalised at release (FY aggregate from `tds_entries`, row reversed on failure/reversal).
- Payout = gross (agreed rate → `creator.ratePaise` → budget/slots) − commission − TDS; `expectedAt = liveAt + PAYOUT_CYCLE_DAYS`; `on_hold` (`kyc_required` / `bank_unverified`) until KYC and penny drop pass; holds release automatically when KYC is approved or the bank account is verified.
- Jobs: `payouts:payout-cycle` (06:00 IST, auto-batch → `draft` for finance approval), `payouts:release-batch`, `payouts:payout-reconcile` (every 30 min), `reconcile:payment-reconcile` (every 15 min), `retention:kyc-aadhaar-purge` (02:30 IST; raw masked-Aadhaar scans kept 30 days), `pdf:{invoice,credit-note,creator-invoice,rate-card,portfolio}`, `export:export`, `payouts:create-payout`.
- Invoice numbers: `VP/2026-27/0001` (prefix from `INVOICE_PREFIX`, default `VP`) (Velvet Pitch), `CN/2026-27/0001` (credit notes), `INV/2026-27/0001` per creator (unique per `issuer_key`), allocated gap-free from `invoice_sequences` under a row lock.
- Discrepancy resolve: diff = declared − actual → an `adjustment` payout (no commission, TDS applies) plus a penalty of 2 × diff, issued as a GST-inclusive credit note (applied FIFO to the brand's next invoice, or refunded through `admin/penalties/:id/refund`).
- Aadhaar: only last 4 digits + vendor ref are stored. Uploaded scans are checked for any 12-digit Verhoeff-valid number and rejected and deleted if one is found. PAN, GSTIN and bank account numbers are envelope-encrypted, with a blind index for de-duplication.
- Exports: field whitelist per scope; brand scopes have no contact fields and read through `BrandPrismaService`. `admin_creators` contact columns need `creator.read_contact` + `reasonCode` and are audited as `creator.contact.export`. Cells are sanitised against formula injection; XLSX is streamed with exceljs.
- PDF: Playwright-core in the worker, JavaScript disabled, network limited to Google Fonts, CDN/API hosts and Instagram/YouTube media. Templates use the Blush palette and Figtree. Portfolio template ids: `tpl_min, tpl_edito, tpl_bold, tpl_soft, tpl_dark` (aliases minimal, editorial, bold, grid/soft, split/dark).

## Schema merge
Core's `money.prisma` models and relations are kept (their back-relations are in `marketplace.prisma`). Changes:
- Added enum values: `PaymentProvider.signzy|idfy`, `PaymentOrderStatus.authorized`, `PayoutBatchStatus.cancelled`, `PenaltyStatus.refunded`.
- `invoices.number` is now unique per `issuer_key` instead of globally.
- New models: `virtual_accounts`, `invoice_sequences`, `invoice_lines`, `credit_notes`, `tds_entries`, `creator_kyc`, `kyc_verifications`.
- Extra columns on payments, payouts, fee rules, invoices and discrepancies.
- `InvoiceKind.credit_note` is unused; credit notes live in `credit_notes`.

## Not verified
Per instruction, nothing was built, installed or run (no `prisma validate`, `tsc` or vitest).
