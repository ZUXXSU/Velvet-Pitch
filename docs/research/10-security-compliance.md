> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 10 — Security & Compliance Plan (Velvet Pitch)
Researched 2026-11-24. Legal points come from secondary law-firm and consultancy summaries. **Verify against the Gazette text with counsel before relying on them.** Library versions are the latest major versions I know of; pin exact versions when you install.

---
## 1. DPDP Act 2023 + DPDP Rules 2025

### 1.1 Timeline
| Date | What applies | Status |
|---|---|---|
| 13/14 Nov 2025 | Rules notified. Rules 1, 2, 17–21 (Data Protection Board) take effect immediately | In force |
| **13 Nov 2026** | Rule 4: Consent Manager registration | **In force (11 days ago)** |
| **13 May 2027** | Rules 3, 5–16, 22, 23: notice, consent, security, breach, retention, children, SDF, rights, cross-border | **~5.5 months away** |
- In Jan 2026 MeitY floated cutting the 18-month window to 12 months, which would have meant Nov 2026. Reporting says no Gazette amendment had been published as of Nov 2026. Reporting also says a Lok Sabha reply on 12 Aug 2026 reaffirmed the Nov 2026 and May 2027 dates. **Plan to May 2027 but build as if the date could be pulled in.** Challenges to the law are pending in the Supreme Court.
- Penalties under the Act go up to ₹250 crore for a failure to keep reasonable security safeguards, and up to ₹200 crore for breach-notification or children's-data failures.

### 1.2 Obligations and what to build
| Obligation (Rule) | Requirement | Feature / table / job |
|---|---|---|
| Notice (R3) | Standalone, plain-language, itemised: what data, which purposes, how to withdraw, how to exercise rights, how to complain to the Board. Available in English and the 22 Eighth-Schedule languages on request (Act s.5) | `privacy_notice_versions(id, version, locale, body_md, published_at)`; notice shown before consent on web and Flutter |
| Consent (Act s.6, R3) | Free, specific, informed, unambiguous, affirmative action. One consent per purpose. Withdrawal must be as easy as giving consent | `consent_purposes` (e.g. `kyc_verification`, `payouts`, `marketing_whatsapp`, `social_analytics`); `consent_records(id, principal_id, purpose_id, notice_version_id, granted_at, withdrawn_at, channel, ip, ua, cm_artefact_id NULL)` append-only; `/me/consents` page; withdrawal enqueues the `consent.withdrawn` BullMQ job, which stops processing and deletes data unless another legal basis applies |
| Consent Managers (R4, from Nov 2026) | Principals may give and manage consent through a registered CM | Store `cm_artefact_id` and accept CM webhooks later. Optional for now |
| Legitimate uses (Act s.7) | Some processing needs no consent | Document payouts, TDS/GST invoicing and KYC needed for tax law as legal obligation or contract. Tag each data field with its legal basis |
| Security (R6) | Encryption, obfuscation/masking/tokenisation, access control, visibility of access (logs), monitoring, backups and continuity, keep logs **≥1 year**, security clauses in processor contracts | Sections 2, 6 and 7 below. `processors` registry (cloud provider, SMS/WhatsApp BSP, KYC vendor, PG) with DPA status |
| Breach (R7) | Tell affected principals **without delay** (nature, consequences, mitigation, contact). Board: initial intimation without delay, then a **detailed report within 72 h** (Board can extend on written request) | `security_incidents(id, detected_at, severity, scope, principals_affected, board_initial_at, board_72h_at, certin_6h_at, users_notified_at, status)`; incident runbook; bulk-notify job (email + in-app + WhatsApp template); one timer drives both deadlines: **CERT-In 6 h, Board 72 h** |
| Retention (R8 + 3rd Sched) | Erase once the purpose is served. For the listed classes (e-commerce ≥2 cr users, online gaming ≥50 lakh, social media ≥2 cr), the purpose counts as served after **3 years of inactivity** and a **48 h** prior warning is required. Keep data, traffic and processing logs **≥1 year** | Velvet Pitch is probably below the thresholds; adopt the pattern anyway. `retention_policies(entity, field_group, basis, ttl_days)`; nightly `retention.sweep` job: find inactive accounts → send "will be erased in 48 h unless you log in" (`erasure_notices`) → erase/anonymise. Keep financial records 8 yrs (Companies Act s.128 / GST 72 months) under the legal-obligation exception |
| Rights (Act s.11–14, R14) | Access (summary of data + processing + who it was shared with), correction/completion/updating, erasure, grievance, nominee. Rights and grievances answered within **≤90 days** | `dsr_requests(id, principal_id, type[access/correct/erase/nominate/grievance], status, due_at = created+90d (internal SLA 30d), handled_by, evidence)`; DPO/grievance contact published; self-serve JSON/PDF export job; admin DSR queue with RBAC `dsr:*` |
| Children (Act s.9, R10) | Under-18 = child. **Verifiable parental consent** using reliable parent identity/age details already held, or a virtual token (e.g. DigiLocker). No tracking, behavioural monitoring or targeted ads aimed at children | Collect DOB at signup. If <18 → `guardian_consents(child_id, guardian_name, relation, verification_method[digilocker_token/existing_user], verified_at, artefact_ref)`; gate payouts and contracts on it (minors also cannot contract on their own; contracts go through the guardian). Exclude minors from ad-targeting analytics. Flag minor creators to brands **without exposing DOB** |
| SDF (Act s.10, R13) | Notified by the government based on volume/sensitivity/risk. Must appoint an India-based DPO, an independent auditor, run an annual DPIA + audit, check algorithms, and may face data-localisation limits | Unlikely at launch. Run a DPIA anyway (KYC + minors make it high risk) |
| Cross-border (R15) | Allowed unless restricted; conditions may be notified. SDFs may be restricted further | Host primary data in India regions: AWS ap-south-1/2, Azure Central/South India, GCP asia-south1/2. Keep a list of foreign sub-processors (email, analytics, LLM). Keep KYC + logs in India |

---
## 2. Aadhaar, PAN, cards, CERT-In
**Aadhaar**
- Aadhaar Act s.29(4) prohibits publishing, displaying or posting Aadhaar numbers. Under the 2017 UIDAI circular, any entity that **stores full Aadhaar numbers** must keep them in an **Aadhaar Data Vault** (encrypted, HSM-backed keys, reference-token mapping, separate access-controlled network). Velvet Pitch is not an AUA/KUA.
- **Recommendation: do not collect full Aadhaar numbers.** Verify identity with **DigiLocker** (issued Aadhaar/PAN documents, OAuth consent) or **Aadhaar Paperless Offline e-KYC (XML + share code / Secure QR)** through a licensed KYC vendor. Store only `aadhaar_last4`, the vendor reference ID, `verified_at` and `method`.
- If an uploaded Aadhaar image is unavoidable, accept **masked Aadhaar** only (UIDAI masked e-Aadhaar shows the last 4 digits). Run server-side OCR; if 12 unmasked digits that pass the Verhoeff check are found, reject the upload or redact it. Purge the raw scan after verification (retention ≤30 d).
**PAN**: needed for TDS (s.194-O/194R, or s.194J for professional fees) and Form 16A. Store it encrypted at field level (envelope encryption through cloud KMS) plus a keyed HMAC for de-dupe lookups. Display masked (`ABCDE****F`). Verify through the NSDL/Protean PAN verification API via a vendor. Do the same for bank account numbers: encrypt, show the last 4 digits, verify with a penny-drop.
**Cards**: RBI card-on-file rules (tokenisation, effective 1 Oct 2022) bar merchants from storing card numbers or CVV. Use the payment gateway's hosted checkout or tokens only; card data never reaches Velvet Pitch servers (keeps PCI scope at SAQ-A).
**CERT-In Directions (28 Apr 2022)**
- Report listed incident types (data breach, data leak, unauthorised access, account compromise, attacks on servers/apps/APIs, ransomware, etc.) to incident@cert-in.org.in **within 6 hours** of noticing them.
- Keep **ICT logs for 180 days rolling, within Indian jurisdiction**, and produce them on request.
- **Sync clocks to NTP** from NIC (samay1.nic.in / samay2.nic.in) or NPL (time.nplindia.org), or to a cloud time source traceable to them. Chrony on VMs. Managed services use the cloud's own sync; document this.
- Designate a Point of Contact with CERT-In.
- Logs: CloudWatch / Log Analytics / Cloud Logging in an India region, retention ≥365 d to satisfy both DPDP R8 and CERT-In, plus WORM archive (S3 Object Lock / Azure immutable blob / GCS bucket lock).

---
## 3. OWASP ASVS 5.0 (released 30 May 2025; 17 chapters, about 345 requirements; L2 is the target)
L2 requirements most relevant here:
- **V1 Encoding/Sanitization**: parameterised Prisma queries only; any `$queryRaw` must use the tagged-template form. Block `$queryRawUnsafe` with an ESLint rule.
- **V2 Validation & Business Logic**: server-side validation (class-validator / zod). Enforce state-machine transitions (application → shortlisted → approved), anti-automation, limits.
- **V3 Web Frontend**: CSP, cookie flags (`__Host-`, Secure, HttpOnly, SameSite=Lax/Strict), HSTS, no sensitive data in localStorage.
- **V4 API & Web Service**: content-type checks, HTTP method allow-list, GraphQL depth limits if GraphQL is used.
- **V5 File Handling**: see section 6.
- **V6 Authentication, V7 Session Management**: see section 6.
- **V8 Authorization**: deny by default, enforce at the function/data/field level (BOLA/BFLA/BOPLA).
- **V9 Self-contained Tokens**: allow-list the `alg`, check `aud`/`iss`/`exp`/`nbf`, manage `kid`.
- **V10 OAuth/OIDC**: PKCE, exact redirect-URI match, `state`/nonce. Applies to the Instagram/YouTube OAuth flows, and the provider tokens must be encrypted at rest.
- **V11 Cryptography**: approved algorithms, KMS-held keys, key rotation.
- **V12 Secure Communication**: TLS 1.2+ everywhere, including database and Valkey TLS in transit.
- **V13 Configuration**: secrets in a vault, no debug output in production.
- **V14 Data Protection**: data classification, no sensitive data in URLs or caches, `Cache-Control: no-store` on PII responses.
- **V15 Secure Coding & Architecture**: dependency management, SBOM, mass-assignment protection.
- **V16 Security Logging & Error Handling**: log auth events and access-control failures, protect logs from injection, send no stack traces to clients.

**OWASP API Security Top 10 (2023) → Velvet Pitch**
| Risk | Where it bites | Control |
|---|---|---|
| API1 BOLA | `/applications/:id`, `/campaigns/:id`, `/deliverables/:id`, KYC docs, invoices | Every query scoped by `brandId` / `creatorId` taken from the token. CASL `accessibleBy()` in the `where` clause. Opaque UUIDv7/ULID IDs. Automated BOLA tests (user A cannot read user B) |
| API2 Broken Auth | OTP login, refresh | Section 6 |
| API3 BOPLA (excessive exposure + mass assignment) | Creator profile returned to brands; `PATCH /campaigns` setting `status`, `budget` or `brandId` | Response DTO allow-lists (`@Expose` + `excludeExtraneousValues`). Input DTOs with `whitelist: true, forbidNonWhitelisted: true`. Never pass `body` straight to Prisma |
| API4 Unrestricted Resource Consumption | OTP sends (SMS cost), uploads, search, exports | Throttler, upload size caps, pagination max 100, query timeouts, per-brand quotas |
| API5 BFLA | Admin endpoints, brand-role functions (Analyst calling payout) | Guard on every route, deny by default, tests that enumerate routes |
| API6 Sensitive Business Flows | Mass applications, fake signups, coupon/payout abuse | Device fingerprint, velocity limits, CAPTCHA (Turnstile/reCAPTCHA Enterprise) on signup |
| API7 SSRF | Fetching social profile/media URLs, webhooks | Egress allow-list, block private IPs and metadata endpoints (169.254.169.254), fetch from an isolated worker |
| API8 Misconfiguration | CORS, headers, verbose errors | helmet, strict CORS origin list, global exception filter |
| API9 Inventory | Old mobile API versions | `/v1` versioning, OpenAPI spec as source of truth, deprecation policy |
| API10 Unsafe 3rd-party consumption | Meta/Google/KYC/PG responses | Validate them with zod, timeouts, verify webhook signatures |

---
## 4. Authorization: RBAC/ABAC for NestJS
| Option | Model | Fit for "admins create roles in DB" | Notes |
|---|---|---|---|
| **CASL** `@casl/ability` 6.x + `@casl/prisma` 1.x | In-process RBAC+ABAC, rules as JSON | **Excellent**: store rules (`action`, `subject`, `conditions` JSON, `fields`, `inverted`) in DB per role, build the Ability per request, `accessibleBy(ability).Campaign` → Prisma `where` | Free, no extra infrastructure, field-level permissions. Must be cached per role version |
| Cerbos (PDP, Apache-2) | Policies as YAML in a sidecar | Medium: roles are policy files. Hub/admin API for dynamic policies; query-plan adapter for Prisma exists | Good audit, policy tests; adds an extra service per cloud |
| OpenFGA / SpiceDB | Zanzibar ReBAC | Good for sharing graphs (team → brand → campaign) | Overkill now, plus data sync burden |
| Permit.io | SaaS (OPA/OPAL) | Great UI | Vendor + data leaves India → DPDP concern |
| Oso Cloud | SaaS Polar | Good | Oso's open-source library was deprecated (2023); now cloud-only |
**Recommendation: CASL + DB-stored permissions.** Tables: `permissions(key e.g. 'creator.kyc:read', description)` seeded from code; `roles(id, scope[admin/brand], name, is_system, version)`; `role_permissions(role_id, permission_key, conditions jsonb, fields text[])`; `user_roles(user_id, role_id, org_id NULL)`. `AbilityFactory` loads them and caches in Valkey under `ability:{roleId}:{version}`, bumping on change. `@CheckPolicies()` guard + `accessibleBy` in repositories. Seed system roles: SuperAdmin, BrandOnboarding, CreatorOnboarding, CampaignSupport, CreatorSupport, CreatorApproval, Execution, Finance; brand side Owner, CampaignManager, Analyst, Finance. Super-admin role edits require MFA step-up + an audit entry, and admins cannot grant permissions they do not hold.

**Postgres RLS as defense-in-depth**: policies such as `USING (brand_id = current_setting('app.brand_id')::uuid)` on brand-scoped tables, plus a non-owner app DB role (`NOBYPASSRLS`). With Prisma, use a client extension that wraps each operation in `$transaction([SELECT set_config('app.user_id',$1,TRUE), set_config('app.brand_id',$2,TRUE), query])` (`is_local=true`, so it is safe with poolers in transaction mode).
- Pros: catches a missed `where` (BOLA).
- Cons: every query becomes a transaction (latency), interactive-transaction nesting is awkward, migrations and admin/cron jobs need a bypass role, harder to debug, Prisma has no native RLS support.
- **Recommendation**: apply RLS only to the highest-risk tables (`creator_contacts`, `kyc_documents`, `bank_accounts`, `applications`) and rely on CASL elsewhere.

---
## 5. Contact-info leak prevention (hard rule: brands never see creator contact)
**Data layer**
1. Put contact PII in a separate table `creator_contact(creator_id, email_enc, phone_enc, whatsapp_enc, email_hmac, phone_hmac)` with **no Prisma relation reachable from brand-facing models**. KYC goes in `creator_kyc` the same way. RLS on these tables allows only `app.actor_type IN ('admin','self')`.
2. Prisma 7 global `omit` (GA since 6.2) on `User.email`/`phone` in the brand-API Prisma client instance. Use separate PrismaClient instances for `brand-api` and `admin-api`, or a `$extends` result extension that throws if a contact field is selected while `actor=brand`.
3. Response DTOs: class-transformer `@Exclude()` on the class + `@Expose()` per field, global `ClassSerializerInterceptor` with `excludeExtraneousValues: true`. `CreatorPublicProfileDto` lists only handle-safe fields (display name, niche, city tier, follower stats, rates).
4. **Serialization tests**: a Jest test walks every brand-facing OpenAPI response schema and fails if a property matches `/email|phone|mobile|whatsapp|contact|aadhaar|pan|account/i`. An e2e test seeds a creator with a canary email/phone (`canary+leak@…`, `+91 90000 00000`) and greps every brand endpoint's JSON for the canary values.
5. Mask creator OAuth handles if needed. Note that social handles themselves are a contact channel (Instagram DM), so decide per business rule. Typically brands see the handle **after** contracting and media links only via platform-proxied embeds.

**Free-text detection** (application notes, briefs, guidelines, chat, captions, bios, file names, OCR of image uploads)
- Normalise first: NFKC, lower-case, strip zero-width characters, map homoglyphs/full-width digits, convert number words in English and Hindi (`zero..nine`, `shunya, ek, do, teen, char, paanch, chhe, saat, aath, nau`) to digits, `(at)/[at]/ at / @` → `@`, ` dot / (dot) / [.]` → `.`, then collapse spaces and punctuation between digits.
- Detectors:
  - Indian mobile `(?:\+?91|0)?[\s-]*[6-9](?:[\s.-]*\d){9}`, confirmed with **libphonenumber-js 1.12.x** `findPhoneNumbersInText(text,'IN')` (use the `max` metadata)
  - email `[\w.+-]+@[\w-]+\.[\w.]+` plus obfuscated "gmail/yahoo/outlook/rediff" without an `@`
  - URLs (linkify-it 5.x) incl. `wa.me`, `t.me`, `instagram.com/`, `linktr.ee`, `bit.ly`
  - UPI IDs `[\w.-]{2,}@(okaxis|oksbi|okhdfcbank|okicici|ybl|ibl|axl|paytm|upi|apl|…)`
  - `@handles` (`(?<![\w.])@[a-z0-9._]{3,30}`)
  - keywords: "whatsapp", "DM me", "call me", "insta", "telegram", "contact me outside", Hindi/Hinglish ("mujhe call karo", "number bhejo")
  - digit-run heuristic: ≥8 digits after normalisation
- Action: score the text. Low score → auto-mask (`[contact removed]`) and show the user a warning. High score, or a repeat offender → hold the message in an admin **review queue** `moderation_items(id, entity_type, entity_id, field, original_enc, masked, detectors jsonb, score, status, reviewer_id, decided_at)` and add strikes to `user_violations` (escalate: warn → restrict → suspend).
- Images/PDF briefs: OCR with Tesseract or cloud OCR (Textract / Azure AI Vision / Cloud Vision, India region) → same pipeline. Optional LLM classifier as a 2nd stage for evasive text, run in an India region.
- Run detection synchronously on write (fast regex) and asynchronously in BullMQ (`moderation.scan`) for OCR/LLM.

---
## 6. Auth hardening
- **OTP**: 6 digits, stored as an HMAC hash, TTL 5 min, ≤5 verify attempts per OTP then invalidate, ≤3 sends per 10 min and ≤10/day per phone, plus per-IP and per-device limits. Exponential lockout. Response does not reveal whether the account exists. SMS-pumping defence: country allow-list (+91), CAPTCHA after 2 sends. Prefer WhatsApp OTP for India (cheaper, verified BSP).
- **JWT**: **EdDSA (Ed25519)** or ES256 via `jose` 6.x. Access token 15 min (claims: `sub, sid, org, roles_ver, amr`, no PII). Refresh token: opaque 256-bit random, stored hashed in `sessions(id, user_id, device_id, family_id, refresh_hash, prev_hash, ip, ua, created_at, last_used_at, revoked_at, revoke_reason)`. **Rotate on every use.** Reuse of an already-rotated token → revoke the whole family and alert. Refresh lifetime: 30 d sliding on mobile, 7 d web, admin 12 h absolute. Rotate keys via JWKS `kid` every 90 d.
- **Device binding (mobile)**: keypair in Android Keystore / iOS Secure Enclave (Flutter `flutter_secure_storage` + platform keys); refresh requests signed (DPoP-style), so a stolen refresh token alone is useless. Play Integrity / App Attest for high-risk actions.
- **Revocation**: `sid` deny-list in Valkey (TTL = access-token lifetime) checked by the guard. "Log out all devices" in the UI. Revoke all sessions on password/role/KYC change.
- **Admin MFA**: mandatory. Passkeys/WebAuthn via `@simplewebauthn/server` 13.x (+ `@simplewebauthn/browser`), TOTP fallback via `otplib` 12.x (secret encrypted). Step-up re-authentication (≤5 min old `amr`) for viewing KYC, exporting, editing roles, approving payouts. Optional admin IP allow-list / ZTNA.
- **Passwords** (if used for brand web): **argon2id** (`argon2` npm 0.4x, m=19 MiB, t=2, p=1 per the OWASP cheat-sheet minimum, or stronger), check against HIBP k-anonymity, min length 8 with no composition rules (ASVS).
- **Rate limiting**: `@nestjs/throttler` 6.x + `@nest-lab/throttler-storage-redis` (works with Valkey). Named throttlers (`otp`, `auth`, `default`, `export`). Edge WAF too (AWS WAF / Azure Front Door WAF / Cloud Armor).
- **Webhooks**: HMAC-SHA256 over the raw body (Nest `rawBody: true`), `crypto.timingSafeEqual`, timestamp tolerance 5 min, idempotency key table `webhook_events(provider, event_id UNIQUE)`. Payment gateways (Razorpay `X-Razorpay-Signature`, Cashfree), Meta `X-Hub-Signature-256`.
- **File uploads**:
  - presigned direct-to-bucket upload into a quarantine bucket, size caps (images 10 MB, video 500 MB, KYC 5 MB)
  - magic-byte sniffing with `file-type` 21.x and an allow-list (jpg/png/webp/heic/pdf/mp4/mov)
  - AV scan: AWS **GuardDuty Malware Protection for S3**; Azure **Defender for Storage on-upload malware scanning**; GCP has no native option → **ClamAV** (clamd container on Cloud Run/GKE, freshclam updates), which is also the portable option everywhere
  - re-encode images with **sharp** 0.34.x (`.rotate()` then output webp/jpeg; metadata stripped by default; no `withMetadata`)
  - PDFs: flatten/sanitise or rasterise briefs; KYC PDFs stay private
  - random object keys, `Content-Disposition: attachment`, serve through short-lived signed URLs (≤5 min) with every KYC view audit-logged. KYC bucket gets a separate KMS key and no public access
- **Headers**: `helmet` 8.x. CSP with nonces (`default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`), HSTS preload, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`. Next.js sets CSP nonces in middleware.
- **Secrets**: AWS Secrets Manager / Azure Key Vault / GCP Secret Manager, accessed through workload identity (no static keys). Rotate: DB creds 30–90 d, JWT signing keys 90 d, KMS automatic yearly. External Secrets Operator if running on Kubernetes.
- Valkey: TLS, ACL users, no PII in job payloads (pass IDs only).

### CI security pipeline (GitHub Actions)
1. **gitleaks** (`gitleaks/gitleaks-action@v2`) pre-commit + PR; GitHub push protection on.
2. **Semgrep** CE (`p/typescript`, `p/nestjs`, `p/owasp-top-ten`, `p/secrets`, Dart rules) + CodeQL (JS/TS) as the SAST gate.
3. **Dependabot** (npm, pub, docker, github-actions) + `npm audit --omit=dev` / `osv-scanner` (covers pub.dev).
4. **Trivy** (`aquasecurity/trivy-action`, pinned to a SHA): image scan + `trivy fs` + `trivy config` for IaC (Terraform/Helm); fail on HIGH/CRITICAL with a fix available. Pin third-party actions by SHA (2025 tj-actions/changed-files compromise).
5. **SBOM**: `syft` or `trivy --format cyclonedx` → attach to release; sign images with **cosign** (keyless) + SLSA provenance (`actions/attest-build-provenance`).
6. DAST: OWASP ZAP baseline against staging nightly. Custom BOLA/contact-leak e2e suite as a required check.
7. Mobile: MobSF scan of APK/IPA, `flutter build --obfuscate --split-debug-info`, certificate pinning optional.

---
## 7. Audit log & log redaction
- Table `audit_log(id bigserial, ts timestamptz, actor_id, actor_type, actor_role, session_id, ip, ua, action e.g. 'kyc.document.view', entity_type, entity_id, org_id, purpose/reason_code, diff jsonb (redacted), request_id, prev_hash bytea, hash bytea)`.
  - `hash = SHA-256(prev_hash || canonical_json(row))`
- Append-only enforcement:
  - DB role has INSERT/SELECT only, no UPDATE/DELETE
  - a trigger raises an error on UPDATE/DELETE
  - a single writer (BullMQ queue, concurrency 1, or `pg_advisory_xact_lock`) keeps the chain linear
- Daily job anchors the head hash in WORM storage (S3 Object Lock compliance mode / immutable blob) and verifies the chain.
- Monthly partitions, retention ≥1 yr (DPDP) and longer for finance.
- **Log every PII view**:
  - admin opens a creator's contact, KYC doc, PAN or bank details
  - exports
  - role/permission changes
  - impersonation
  - DSR actions
  - auth events
  - moderation decisions
- PII reveal UX: masked by default, "Reveal" requires a reason code + step-up MFA. Show "who viewed my data" to the creator (supports the DPDP access right).
- **pino** 9.x/10.x via `nestjs-pino` 4.x: set `redact: { paths: ['req.headers.authorization','req.headers.cookie','*.password','*.otp','*.email','*.phone','*.whatsapp','*.pan','*.aadhaar*','*.accountNumber','*.ifsc','*.gstin','*.accessToken','*.refreshToken','body.*.email'], censor: '[REDACTED]' }`. Paths are not recursive, so also run a custom serializer that applies the section 5 detectors to message strings. Never log request bodies on `/auth` or `/kyc`. Sentry: `sendDefaultPii: false` + `beforeSend` scrubbing, EU/US region → note it as a cross-border sub-processor, or self-host.

---
## 8. Master checklist (deadline-ordered)
| By | Item |
|---|---|
| Now (in force) | Board complaint handling (no build). CERT-In: 6 h reporting runbook, 180 d India logs, NTP, PoC. RBI: no card storage. Aadhaar: no full-number storage / ADV avoidance. IT Act s.43A / SPDI Rules 2011 still apply until May 2027 (reasonable security practices, e.g. ISO 27001) |
| Nov 2026 (done) | Consent Manager registrations open: design `consent_records.cm_artefact_id` |
| Q1 2027 | Data inventory + RoPA, DPIA (KYC + minors), processor DPAs, India-region hosting confirmed, DPO/grievance officer named |
| **13 May 2027** | Notice (R3), per-purpose consent + withdrawal, R6 safeguards, R7 breach 72 h flow, R8 retention jobs + 1 yr logs, R10 parental consent, R14 DSR portal ≤90 d, R15 transfer register |
| Launch gate | ASVS L2 self-assessment, API Top-10 test suite, pentest (CERT-In-empanelled auditor), contact-leak canary tests green |

## Sources
- DPDP Rules timeline: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months ; https://indiadatalaw.org/deadlines/ ; https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/
- Proposed 12-month cut: https://ssrana.in/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs/ ; https://dpdprules.org/blog/dpdp-18-months-to-12-months-proposal ; https://theprivacylabs.com/blogs/dpdp-13-november-2026-what-starts
- Rule details: https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/ ; https://www.taxmann.com/post/blog/personal-data-breach-intimation-rule-7-dpdp ; https://www.dsci.in/files/content/knowledge-centre/2025/Insight-Brief-on-DPDP-Rules.pdf ; https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2025/12/dpdp-act-and-rules-compliance-roadmap.pdf.coredownload.pdf ; PIB: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- OWASP ASVS 5.0: https://owasp.org/ASVS/ ; https://github.com/OWASP/ASVS ; https://softwaremill.com/whats-new-in-asvs-5-0/
- OWASP API Top 10 2023: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- CERT-In directions (28 Apr 2022): https://www.cert-in.org.in/Directions70B.jsp
- UIDAI Aadhaar Data Vault circular / offline e-KYC: https://uidai.gov.in/ (circulars; Paperless Offline e-KYC)
- Not re-fetched this session (from prior knowledge): CERT-In, UIDAI, RBI tokenisation, library versions, cloud malware-scanning products.
