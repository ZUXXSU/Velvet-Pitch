> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 07 — Payments, KYC, Tax, OTP (Velvet Pitch) — researched 2026-11-24

Confidence key: [V] verified on official/primary page this session · [S] secondary sources agree · [M] from prior knowledge, re-verify · [?] conflicting/unknown.

## 0. TL;DR recommendation
- **PG (brand collections):** Razorpay — Orders API + Standard Checkout (web dashboard) + Payment Links / Invoices for brands; Smart Collect (virtual account) per brand for large NEFT/RTGS B2B transfers. 
- **Payouts (creators):** RazorpayX Payouts (same vendor = one KYC, one recon). Cashfree Payouts = fallback/second rail.
- **Creator credits in-app:** **CANNOT be Razorpay-only inside the Play/App Store apps.** Android India: Google Play Billing mandatory, Razorpay allowed only *alongside* it via User Choice Billing (−4% fee). iOS India: StoreKit IAP mandatory (no India alternative as of Nov 2026). Strong product suggestion: drop paid credits from the apps, or monetise creators via a commission deducted from payouts (no store fee applies).
- **KYC:** Cashfree Secure ID (or Signzy/IDfy) for PAN (+ PAN-Aadhaar link status), bank account (penny-drop / reverse penny drop), GSTIN; Aadhaar via DigiLocker or UIDAI offline XML; store only masked Aadhaar (last 4).
- **OTP:** WhatsApp authentication template (Meta Cloud API, INR-billed WABA, ~₹0.115/msg) primary + DLT-registered SMS fallback via MSG91 (~₹0.15–0.25/SMS). Firebase Phone Auth (~$0.06–0.07/SMS ≈ ₹5–6) only as quick-start; too expensive at scale.
- **Tax:** Engage a CA before launch. Key decision = principal vs marketplace (e-commerce operator) model; drives GST base and whether 194-O / GST TCS apply.

## 1. Razorpay — collections
### 1.1 Orders + Checkout flow (web / Flutter)
1. Backend `POST /v1/orders` {amount (paise), currency:"INR", receipt:<internal id>, notes:{brandId,campaignId}} → `order_id`. Persist order as `created`.
2. Client opens Checkout (web `checkout.js` / Flutter `razorpay_flutter` `open({key, order_id, amount, prefill})`).
3. Client gets `razorpay_payment_id, razorpay_order_id, razorpay_signature` → POST to backend.
4. Backend verifies `HMAC_SHA256(order_id + "|" + payment_id, key_secret) == razorpay_signature` → mark `authorized/paid` provisionally.
5. **Source of truth = webhook** `order.paid` / `payment.captured` (also `payment.failed`, `refund.processed`, `invoice.paid`, `payment_link.paid`, `virtual_account.credited`). Verify `X-Razorpay-Signature` = HMAC_SHA256(**raw body**, **webhook secret**) — NOT the key secret; in NestJS keep `rawBody: true`. Dedupe on `x-razorpay-event-id` header (unique per event; at-least-once delivery; retries w/ exponential backoff for 24 h). State machine forward-only (events may arrive out of order).
6. Enable auto-capture (payment_capture) in dashboard; reconcile daily via `GET /v1/payments?from&to` + settlements API.
- Docs: https://razorpay.com/docs/webhooks/validate-test/ · https://razorpay.com/docs/webhooks/best-practices/ · https://razorpay.com/docs/api/orders/
- Flutter SDK: `razorpay_flutter` **1.4.7** (pub.dev, published ~Sep 2026), Android minSdk 19, iOS 10+ [V] https://pub.dev/packages/razorpay_flutter
- Outgoing-call idempotency: Payouts use `X-Payout-Idempotency`; refunds/transfers have their own `X-*-Idempotency` headers. Orders: use your own `receipt` uniqueness + DB unique key.

### 1.2 Brands (B2B)
- **Payment Links / Invoices API** (`POST /v1/invoices` with customer GSTIN, line items, SAC) — emailed/SMS link, webhook `invoice.paid`. Razorpay invoices are not a GST e-invoice (IRN) — generate tax invoice from your own system (or Zoho/ClearTax) and attach link.
- **Smart Collect** (virtual account + VPA per brand) for large NEFT/RTGS/IMPS: `POST /v1/virtual_accounts` → webhook `virtual_account.credited` → match by VA id. Best for > ₹1–2 lakh campaign payments (no % card fee; flat fee per credit).
- Pricing [S] (Razorpay blog/pricing): standard 2% + 18% GST on cards/UPI/netbanking/wallets; 3% for Amex/Diners/corporate cards/EMI. UPI MDR situation 2026 is conflicting [?] — Razorpay posts mention 0.4% MDR on UPI P2M > ₹2,000 from 15 Oct 2026 vs "enabling law only"; confirm with sales. Negotiate ~1.6–1.8% at volume. https://razorpay.com/pricing/

## 2. RazorpayX Payouts — creators
Flow:
1. `POST /v1/contacts` {name, email, contact, type:"vendor", reference_id:creatorId}
2. `POST /v1/fund_accounts` {contact_id, account_type:"bank_account", bank_account:{name, ifsc, account_number}} (or `vpa`).
3. **Validate**: `POST /v1/fund_accounts/validations` (penny drop ₹1, returns `results.account_status`, `registered_name`) → fuzzy-match name vs PAN name (≥ 80%). Mar 2026 changelog adds **Reverse Penny Drop** (creator pays ₹1 via UPI; returns account + holder) [S].
4. `POST /v1/payouts` {account_number:<RazorpayX acct>, fund_account_id, amount (net of TDS), currency, mode:"IMPS"|"NEFT"|"RTGS", purpose:"payout", queue_if_low_balance:true, reference_id:payoutId, narration} with header **`X-Payout-Idempotency: <uuidv4 stored per payout>`** — mandatory for all payouts since 15 Mar 2025 (400 if missing) [S] https://razorpay.com/docs/api/x/payout-idempotency/make-request
5. Webhooks: `payout.processed` (has `utr`), `payout.reversed`, `payout.failed`, `payout.queued`, `payout.updated`; `fund_account.validation.completed/failed`. Store UTR on payout row; show to creator.
6. Bulk: dashboard CSV bulk upload or loop API with per-row idempotency keys (preferred). Approval workflows available in dashboard.
- Pricing [S, verify]: IMPS/UPI ₹4 (<₹1k) / ₹6 (₹1k–25k) / ₹9 (>₹25k); NEFT/RTGS ₹5 + GST; paid plans reduce; validations ~₹2–3 each [M]. https://razorpay.com/x/payouts_x/ · https://razorpay.com/x/pricing/
- Discrepancy flow: payout = agreed − withheld diff; create ledger entry `penalty_owed_to_brand = 2 × diff` → issue **credit note** to brand (GST-adjusting) or refund via `POST /v1/payments/:id/refund` (X-Refund-Idempotency).

## 3. Alternatives
| Vendor | PG | Payouts | Notes |
|---|---|---|---|
| Razorpay + RazorpayX | 2% std | ₹4–9/IMPS | Best docs, Flutter SDK, Smart Collect, one KYC. **Pick.** |
| Cashfree PG + Payouts | 1.95% std; promos (0% up to ₹20L GMV for new merchants Jul 2026) | custom; Cashgram IMPS ₹2.5/5/10, NEFT ₹1.75 | Strong Secure ID (KYC) in same account; good 2nd rail. https://www.cashfree.com/payment-gateway-charges/ |
| PhonePe PG | competitive UPI-heavy | no mature payouts API | UPI conversion strong; weaker B2B. |
| Juspay (HyperCheckout) | orchestration over multiple PGs | — | Only at large scale (enterprise pricing). |

## 4. App-store billing — CRITICAL
**Google Play (India)** [V] https://support.google.com/googleplay/android-developer/answer/13306652
- Payments policy: in-app purchase of digital features/virtual currency (credits) must use Play Billing unless an exemption applies (physical goods/services consumed outside the app are exempt).
- India: since 2023 (post-CCI Oct 2022), any developer may offer an alternative billing system **alongside** Play Billing (user choice). Fee reduced by 4 pp (15% tier → 11%; 30% → 26%). Must use Alternative Billing APIs (mandatory since 13 Mar 2024), report transactions within 24 h, certify PCI-DSS, enrol in Play Console. **Alternative-only (Razorpay only) is NOT permitted** for India users.
- June 2026 "Play expanded billing" (service fee 10% on first $1M + separate 5% billing fee; external links allowed) is US/EEA/UK only; India "later" [V] https://android-developers.googleblog.com/2026/06/play-expanded-billing.html
**Apple (India)** [S]: StoreKit IAP mandatory for digital consumables (credits) — 30%, or 15% via Small Business Program. CCI case vs Apple still pending (Delhi HC barred final order before 15 Jul 2026; no remedy in force found). No India entitlement for external payment links. Guideline 3.1.3(b) multiplatform requires items also be available via IAP.
**Options for creator credits:**
 A. Play Billing + UCB (Razorpay as user-choice option) on Android; IAP on iOS. Price credits with store fee buffer (₹400 → net ~₹340–356).
 B. **Recommended**: remove paid credits from the apps; take creator monetisation as a % commission deducted from payouts (real-world service — no store billing). Or grant free/earned credits (allowed) only.
 C. Web-only credit purchase with zero in-app mention/link: grey area; Apple 3.1.3(b) risk; avoid.

## 5. KYC verification
- **Aadhaar**: private entities can't do UIDAI online e-KYC/OTP auth unless approved under Aadhaar Authentication for Good Governance (Amendment) Rules, 31 Jan 2025 (application via swik.meity.gov.in portal; ministry approval). Practical route: **DigiLocker** (consent flow, issued Aadhaar doc via vendor such as Setu/Digio/Cashfree/HyperVerge) or **UIDAI Paperless Offline e-KYC XML** (signed zip + share code; verify signature with UIDAI public key). Store **masked Aadhaar (last 4 only)**; if full number/XML stored → Aadhaar Data Vault (UIDAI FAQ Nov 2025). Do not collect Aadhaar unless needed — PAN + bank is sufficient for payouts/TDS. https://uidai.gov.in/en/aadhaar-paperless-offline-e-kyc · https://www.uidai.gov.in/images/FAQs_Aadhaar_Data_Vault_03112025_v10.pdf
- **PAN**: PAN verify (name, status, `aadhaar_seeding_status`) — inoperative PAN (not Aadhaar-linked) ⇒ TDS at 20% (s.206AA). 
- **Bank**: penny drop / reverse penny drop (RazorpayX validation or Cashfree BAV). Cancelled cheque = OCR optional, penny drop is the real proof.
- **GSTIN**: GSTIN verification API (legal name, status, state) — needed for creators/brands invoicing.
- Vendors: Cashfree Secure ID (wallet-based, custom pricing) https://www.cashfree.com/secure-id/pricing/ ; Signzy, IDfy, HyperVerge, Digio, Setu, Karza/Perfios — all custom quotes. Ballpark [M]: PAN ₹1–3, PAN-Aadhaar link ₹1–3, bank penny drop ₹2–4, GSTIN ₹1–2, DigiLocker Aadhaar ₹5–15 per check.

## 6. Tax
- **GST on Velvet Pitch fee**: 18%, SAC 998361 (advertising services) or 998397 (sponsorship/brand promotion) [S] — CA to fix. Invoice fields (Rule 46): supplier name/address/GSTIN, serial no. (≤16 chars, unique per FY), date, recipient name/GSTIN/address, place of supply + state, SAC, description, taxable value, rate, CGST/SGST or IGST amounts, total, signature/DSC, reverse charge Y/N.
- **Principal vs marketplace**: If Velvet Pitch invoices brand for full campaign value (principal) → GST 18% on whole value; creators unregistered (<₹20L) give no ITC. If Velvet Pitch acts as pure agent/e-commerce operator facilitating creator → GST on fee only, but then GST TCS u/s 52 (0.5% since Jul 2024 [M]) and TDS 194-O may apply. Major structuring decision.
- **E-invoicing (IRN)**: mandatory for B2B when AATO > ₹5 cr in any FY since 2017-18; 30-day IRN reporting limit for AATO ≥ ₹10 cr (from 1 Apr 2025) [S]. Not needed at launch; design invoice model to add IRN later.
- **TDS on creator payouts** (Income-tax Act 1961 to 31 Mar 2026; from 1 Apr 2026 Income-tax Act 2025 s.393 table items — quote new item numbers in returns or validation fails [S]):
  - 194J professional fees: 10%, threshold ₹50,000/yr (from 1 Apr 2025) [S].
  - 194C (if treated as advertising work contract): 1% individual/HUF, 2% others; ₹30k single / ₹1L aggregate [S].
  - 194-O (only in marketplace model): 0.1% (since 1 Oct 2024) [M]; ₹5L threshold for individuals.
  - 194R (barter / product kept by creator): 10% on FMV, ₹20,000/yr threshold; deductor = whoever gives benefit (brand, or Velvet Pitch if it supplies product); benefit in kind ⇒ deductor pays TDS itself or collects before release. Product returned ⇒ no 194R [S].
  - No PAN / inoperative PAN ⇒ 20%. Brands will deduct TDS on Velvet Pitch's invoices (194J/194C) → reconcile via Form 26AS.
  - Compliance: TAN, deposit by 7th of next month, quarterly 26Q, Form 16A within 15 days of 26Q due date; s.393 item mapping ambiguous across sources — confirm with CA.
  - Refs: https://www.zoho.com/in/books/academy/taxes-and-compliance/income-tax-act-tds-tcs-updates-india.html · https://cleartax.in/s/tds-and-tcs-changes-from-april-2026 · https://incometaxindia.gov.in/Documents/Left%20Menu/Threshold_limits_tax_deductor.htm

## 7. OTP delivery
- **WhatsApp Cloud API authentication template** (copy-code / one-tap button; OTP TTL). Per-message pricing (since Jul 2025). India domestic authentication ≈ **₹0.115** per delivered msg (INR card eff. 1 Oct 2026) [S]; Indian-registered business required else authentication-international ₹2.50. Need **new WABA with INR billing**; +18% GST; BSP markup extra (AiSensy ₹0.145, MSG91 = Meta rate + ₹500/mo per number). https://developers.facebook.com/docs/whatsapp/pricing
- **SMS fallback** via MSG91/Gupshup (~₹0.15–0.25 + GST): TRAI DLT — register entity (PE ID) on an operator DLT portal (Jio/Airtel/Vi/BSNL), 6-char sender header, OTP content template (service-implicit/transactional), **variable tagging mandatory for templates after ~15 Jan 2026** ({#numeric#} for OTP, {#url#}, {#cbn#}) per TRAI Direction 18 Nov 2025; whitelist URLs/callback numbers. Takes ~3–7 days. https://trai.gov.in/sites/default/files/2025-11/Directions_18112025_0.PDF
- **Email OTP**: AWS SES / Resend for brands (web).
- **Firebase Phone Auth**: ~$0.06–0.07/SMS India (≈₹5–6) after 10/day free; no DLT work but 25–50× costlier. https://cloud.google.com/identity-platform/pricing
- Twilio Verify: expensive for India; skip. Interakt/Gupshup: fine BSPs.
- Backend: own OTP service (hash OTP, 5-min TTL, 3–5 attempts, rate-limit per phone/IP, WhatsApp → SMS fallback after 30 s or on `failed` status webhook).

## 8. Client compliance checklist
1. Company incorporation (Pvt Ltd), PAN, TAN, current account, **GST registration** (mandatory: interstate services / e-commerce; register at start).
2. **Razorpay KYC** (CoI, PAN, GST cert, bank proof, director KYC, website with T&C/privacy/refund/contact pages, business-category = "Marketing/Advertising services"); **RazorpayX activation** (separate KYC, current account/RazorpayX Lite funding).
3. Google Play: Payments profile; enrol Alternative billing (India) if using UCB; PCI-DSS attestation (Razorpay AOC suffices for SAQ-A). Apple: Paid Apps Agreement, Small Business Program.
4. **Meta Business verification** + WABA (INR), display-name approval, authentication template approval.
5. **TRAI DLT**: entity (PE) registration, header, OTP templates with variable tags.
6. DPDP Act 2023 / DPDP Rules 2025: consent notice for KYC data, retention policy, grievance officer; Aadhaar masking/vault rules.
7. CA engagement: principal vs marketplace decision, SAC, TDS section per payout type, 26Q/16A, GSTR-1/3B, e-invoicing readiness.
8. KYC vendor agreement(s) + DigiLocker requester onboarding (via vendor).

## 9. Monthly cost model (illustrative: 1,000 creators, 200 payouts, ₹50L brand GMV, 10k OTPs)
- PG 2% on ₹50L ≈ ₹1,00,000 + GST (Smart Collect NEFT for large brand payments cuts most of this to flat fees).
- Payouts 200 × ₹6–9 ≈ ₹1,800 + GST.
- KYC 200 new creators × ~₹10 bundle ≈ ₹2,000.
- OTP: 10k × ₹0.115 WhatsApp ≈ ₹1,150 (+ SMS fallback 20% × ₹0.2 ≈ ₹400) vs Firebase ≈ ₹55,000.
- Store fees if credits via IAP/Play: 15% (Apple SBP) / 11% (Play UCB) / 15% (Play Billing).
