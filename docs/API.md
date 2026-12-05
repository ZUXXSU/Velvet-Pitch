# Velvet Pitch API (as implemented)

227 routes in total (checked by `backend/test/e2e/route-guards.e2e-spec.ts`); the 221 non-webhook routes are also in `backend/openapi/openapi.json` (the 5 webhook routes and the DigiLocker callback are excluded on purpose).

Built from every `*.controller.ts` under `backend/src` on 2026-11-24. All paths are under `/v1` except health and JWKS. JSON is camelCase and money is integer paise (`*Paise`).

How to read the Auth column:
- **public**: no token needed.
- **user**: any signed-in user (Bearer token, or the cookie when `X-Client: web` is sent).
- **creator**, **brand**, **admin**: the user kind. `brand` routes are also scoped to the caller's own brand.
- `perm:x`: the permission key that is required.
- `step-up`: needs a recent step-up via `auth/step-up/verify`.

Conventions:
- A **list** response is `{data, meta:{page,pageSize,total}}`.
- **Job** means the route returns `{jobId}` (HTTP 202); poll `GET jobs/:id`.
- Web clients send `X-Client: web`. On auth routes the tokens then go into cookies and are left out of the body.
- Cookie-authenticated mutations also need `X-CSRF: 1`.

## Core

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | /health, /health/live, /health/ready | public | – | health status |
| GET | /.well-known/jwks.json | public | – | JWKS |
| POST | auth/otp/send | public | `{channel: whatsapp\|sms\|email, identifier, purpose: login\|signup}` | OtpSent |
| POST | auth/otp/verify | public | `{otpId, code}` | AuthTokens, or `{mfaRequired, mfaToken}` |
| POST | auth/creator/signup | public | `{name, instagram, youtube?, email, whatsapp, yearsExperience, dateOfBirth?}` | OtpSent |
| POST | auth/brand/signup | public | `{companyName, gstin, workEmail, phone, password, contactName?}` | OtpSent |
| POST | auth/login | public | `{email, password}` | AuthTokens, or `{mfaRequired, mfaToken, methods, enrollmentRequired?}`. Admins never get tokens here: with no factor enrolled the response has `enrollmentRequired: true` and the `mfaToken` only opens `auth/mfa/totp/enroll` and `auth/mfa/totp/enroll/verify` |
| POST | auth/google | public | `{idToken}` | AuthTokens, or `{mfaRequired, mfaToken}` |
| POST | auth/mfa/verify | public | `{mfaToken, code}` | AuthTokens |
| POST | auth/mfa/webauthn/options · auth/mfa/passkey/options | public | `{mfaToken}` | WebAuthn request options |
| POST | auth/mfa/webauthn/verify | public | `{mfaToken, response}` | AuthTokens |
| POST | auth/mfa/passkey/verify | public | `{mfaToken, credential}` | AuthTokens |
| POST | auth/mfa/totp/enroll | public | `{mfaToken}` | `{secret, otpauthUrl}` |
| POST | auth/mfa/totp/enroll/verify | public | `{mfaToken, code}` | AuthTokens |
| POST | auth/mfa/totp/setup | user | – | `{secret, otpauthUrl}` |
| POST | auth/mfa/totp/enable · auth/mfa/totp/confirm | user | `{code}` | `{ok}` |
| GET | auth/mfa/devices | user | – | `[{id, type: totp\|passkey, name?, createdAt, lastUsedAt?}]` |
| DELETE | auth/mfa/devices/:id | user, step-up | – | 204 |
| POST | auth/webauthn/register/options · auth/mfa/passkeys/options | user | – | WebAuthn creation options |
| POST | auth/webauthn/register/verify | user | `{response, name?}` | `{ok, id}` |
| POST | auth/mfa/passkeys | user | `{credential, name?}` | `{ok, id}` |
| POST | auth/step-up/options | user | – | `{methods: (totp\|webauthn)[], webauthn}` |
| POST | auth/step-up/verify | user | `{method:'totp', code}` or `{method:'webauthn', response}` | `{ok, validUntil}` |
| POST | auth/step-up | user | `{code}` | `{ok, validUntil, stepUpUntil}` |
| POST | auth/step-up/passkey/options | user | – | WebAuthn request options |
| POST | auth/step-up/passkey/verify | user | `{credential}` | `{ok, validUntil, stepUpUntil}` |
| POST | auth/refresh | public | `{refreshToken?}` (web: from the cookie) | AuthTokens |
| POST | auth/logout | user | – | `{ok}` |
| POST | auth/password/forgot | public | `{email}` | 202 `{ok}` |
| POST | auth/password/reset | public | `{token, password}` | `{ok}` |
| POST | auth/password/set | public | `{token, password}` | AuthTokens |
| POST | auth/password/change | user | `{currentPassword, newPassword}` | `{ok}` |
| GET | me | user | – | Me |
| POST | me/devices | user | `{token, platform: android\|ios\|web}` | device row |
| DELETE | me/devices | user | `{token}` | result |
| GET | meta/lookups | public | – | Lookups (`cities[].tier` is a number) |
| POST | uploads/presign | user | `{purpose, contentType, sizeBytes, fileName?}` | `{uploadUrl, method, headers, key, expiresAt}` |
| GET | jobs/:id | user (job owner) | – | `{id, status: queued\|running\|done\|failed, resultUrl?, error?}` |
| GET | notifications | user | `page, pageSize, sort, unread=true\|false` | list + `unread` count |
| PATCH | notifications/:id/read | user | – | Notification |
| POST | notifications/read-all | user | – | `{updated}` |

## Creator

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | creator/profile | creator | – | CreatorProfile |
| PATCH | creator/profile | creator | partial `{name, bio, category, city, state, languages, ratePaise, yearsExperience, avatarKey, coverKey, email, whatsapp}` | CreatorProfile |
| GET | creator/settings | creator | – | `{notifications:{push,email,whatsapp,newCampaigns,applicationUpdates,payouts,reminders}, language: en\|hi, profileVisible, preferredCategories}` |
| PUT | creator/settings | creator | the same shape, all fields optional | CreatorSettings |
| GET | creator/blocked-brands | creator | – | `[{brandId, name, logoUrl?, blockedAt}]` |
| POST | creator/blocked-brands | creator | `{brandId, reason?}` | BlockedBrand[] |
| DELETE | creator/blocked-brands/:brandId | creator | – | `{ok}` |
| GET | creator/dashboard | creator | – | CreatorDashboard |
| GET | creator/credits | creator | – | Credits |
| GET | creator/portfolio | creator | – | PortfolioItem[] |
| POST | creator/portfolio | creator | `{brandName, title, type, link, coverKey?, views?, likes?, position?}` | PortfolioItem |
| PATCH | creator/portfolio/:id | creator | partial; `coverKey` may be null | PortfolioItem |
| DELETE | creator/portfolio/:id | creator | – | `{ok}` |
| GET | portfolio-templates | user | – | `[{id, key, name, previewUrl?, accent, layout, font}]` |
| POST | creator/portfolio/export | creator | `{templateId: template key or alias, itemIds[]}` | Job |
| GET | campaigns | creator | `q, type, category, tier, budgetMin, budgetMax` (paise), `page, pageSize, sort` | list of Campaign (with `hasApplied`) |
| GET | campaigns/:id | creator | – | Campaign |
| POST | campaigns/:id/apply | creator | `{note?}` | 201 `{application, creditsCharged, balanceAfter}`. Errors: 402 INSUFFICIENT_CREDITS, 409 ALREADY_APPLIED / CAMPAIGN_CLOSED, 422 NOT_ELIGIBLE |
| GET | creator/applications | creator | `status`, page params | list of Application |
| GET | creator/applications/:id | creator | – | Application |
| POST | creator/applications/:id/withdraw | creator | – | Application |
| POST | creator/applications/:id/submissions | creator | `{url, caption?, proofKey?}` | `{id, url, caption, status, createdAt, reviewNote}` |
| GET | creator/applications/:id/metrics | creator | – | PostMetrics or null |
| GET | creator/socials | creator | – | SocialAccount[] |
| POST | creator/socials/:platform/connect | creator | – | `{authUrl}` |
| DELETE | creator/socials/:platform | creator | – | `{ok}` |
| GET | social/:platform/callback | public | OAuth query | 302 redirect |
| GET | creator/hashtags | creator | – | Hashtags |
| GET | creator/kyc | creator | – | KycOverview |
| PUT | creator/kyc/pan | creator | `{pan, nameOnPan}` | KycOverview |
| POST | creator/kyc/aadhaar/digilocker | creator | – | `{redirectUrl}` |
| PUT | creator/kyc/documents/:type | creator | `{key}` | KycOverview |
| PUT | creator/kyc/bank | creator | `{holderName, accountNumber, ifsc}` | KycOverview |
| PUT | creator/kyc/gst | creator | `{gstin}` or `{skip:true}` | KycOverview |
| POST | creator/kyc/submit | creator | – | KycOverview |
| GET | kyc/digilocker/callback | public | `state` | 302 to `/kyc/?digilocker=…` |
| GET | creator/payouts | creator | – | `{summary, upcoming: Payout[], history: Payout[]}` |
| GET | creator/invoices | creator | `status`, page params | list of Invoice |
| POST | creator/invoices | creator | `{brandName, campaignId?, brandGstin?, brandAddress?, items:[{description, amountPaise, quantity?}], applyGst?, issuedAt?, dueAt?, notes?, status?}` | Invoice |
| POST | creator/invoices/:id/pdf | creator | – | Job |
| POST | creator/rate-cards | creator | `{brandName, deliverables: (string \| {label, ratePaise?})[], ratePaise, validDays?, notes?}` | Job |

## Brand

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | brand/profile | brand, perm:brand.read | – | BrandProfile `{…BrandSummary, legalName, gstin, state, website, about, handles[], status, billingEmail, createdAt}` |
| PATCH | brand/profile | brand, perm:brand.update | partial `{name, legalName, category, city, state, website, about, handles, logoKey, coverKey, billingEmail}` (nullable fields) | BrandProfile |
| GET | brand/settings | brand, perm:brand.read | – | `{notifications:{email,push,newApplicants,weeklyReport,invoices}, defaultDelegation:{delegateToVelvet,autoApprove}, timezone}` |
| PUT | brand/settings | brand, perm:brand.update | the same shape, all fields optional | BrandSettings |
| GET | brand/blocked-creators | brand, perm:brand.read | – | `[{creatorId, name, handle, avatarUrl?, reason?, blockedAt}]` |
| POST | brand/blocked-creators | brand, perm:campaign.update | `{creatorId, reason?}` | BlockedCreator[] |
| DELETE | brand/blocked-creators/:creatorId | brand, perm:campaign.update | – | `{ok}` |
| GET | brand/team | brand, perm:brand.read | – | `{members: TeamMember[], invites: TeamInvite[]}` |
| POST | brand/team/invites | brand, perm:team.manage | `[{email, role}]` | TeamInvite[] |
| POST | brand/team/invites/:id/resend | brand, perm:team.manage | – | TeamInvite |
| DELETE | brand/team/invites/:id | brand, perm:team.manage | – | `{ok}` |
| PATCH | brand/team/:memberId | brand, perm:team.manage | `{role}` | TeamMember |
| DELETE | brand/team/:memberId | brand, perm:team.manage | – | `{ok}` |
| POST | brand/invites/accept | public (optional user) | `{token, name?, password?, phone?}` | `{brandId, brandName, role, userId, nextStep: sign_in\|set_password\|refresh_session}` |
| GET | brand/campaigns | brand, perm:campaign.read | `status, q`, page params | list of Campaign |
| POST | brand/campaigns | brand, perm:campaign.create | `{title, type, contentType, budgetPaise?, productValuePaise?, deliverables[], slots, deadline, guidelines?, coverKey?, criteria, creditCost?}` | Campaign |
| GET | brand/campaigns/:id | brand, perm:campaign.read | – | Campaign |
| PATCH | brand/campaigns/:id | brand, perm:campaign.update | partial; `coverKey` may be null | Campaign |
| POST | brand/campaigns/:id/publish | brand, perm:campaign.publish | – | Campaign |
| POST | brand/campaigns/:id/resume | brand, perm:campaign.publish | – | Campaign |
| POST | brand/campaigns/:id/pause, /close | brand, perm:campaign.update | – | Campaign |
| GET | brand/campaigns/:id/delegation | brand, perm:campaign.read | – | DelegationRules |
| PUT | brand/campaigns/:id/delegation | brand, perm:campaign.update | DelegationRules | DelegationRules |
| GET | brand/campaigns/:id/posts | brand, perm:campaign.read | – | `[{id, applicationId?, creatorId, creatorName, creatorHandle, creatorAvatarUrl?, platform, url, status, postedAt?, metrics?}]` (not paginated) |
| GET | brand/campaign-requests | brand, perm:campaign.read | – | `[{id, brand, brief, status: new\|in_progress\|converted\|rejected, campaignId, requestedBy, handledById, note, createdAt, updatedAt}]` |
| POST | brand/campaign-requests | brand, perm:campaign_request.manage | `{brief}` | CampaignRequest |
| GET | brand/applications | brand, perm:application.read | `campaignId, status, q`, page params | list of Application (creator is a brand-safe CreatorPublic) |
| GET | brand/applications/:id | brand, perm:application.read | – | Application |
| POST | brand/applications/:id/approve, /shortlist, /reject | brand, perm:application.decide | `{reason?}` | Application |
| POST | brand/applications/bulk | brand, perm:application.decide | `{ids[], action, reason?}` | `{updated: id[], failed: [{id, code, message}]}` |
| GET | brand/reports/dashboard | brand | `range=7d\|30d\|90d\|all` | BrandDashboard |
| GET | brand/reports/campaigns | brand | – | CampaignReport[] (not paginated, no range filter) |
| GET | brand/billing/summary | brand, perm:billing.read | – | `{outstandingPaise, overduePaise, openInvoices, paidThisMonthPaise, paidLifetimePaise, creditBalancePaise, unallocatedPaise, lastPayment?, virtualAccount?}` |
| GET | brand/invoices | brand, perm:billing.read | `status, campaignId`, page params, `sort` (issuedAt\|totalPaise\|number) | list of Invoice (+ kind, dueAt, amountDuePaise, cgst/sgst/igst, creditAppliedPaise, paidAt) |
| POST | brand/invoices/:id/pay | brand (owner/finance), perm:billing.read | – | `{provider, orderId, amountPaise, currency, invoiceId, invoiceNumber, mode, razorpay?:{keyId, orderId, name, description, prefill}, cashfree?:{paymentSessionId, mode}}` |
| POST | brand/payments/verify | brand, perm:billing.read | `{provider?, orderId, paymentId?, signature?}` | `{status: paid\|processing\|failed, provider, orderId, invoiceId?}` |
| GET | payments/config | public | – | `{brandCheckout:{enabled, provider, keyId?, mode, scriptUrl, cashfreeMode?}}` |
| POST | exports | brand or admin | `{scope, format, range?, fields?, filters?, reasonCode?}` | Job |

## Privacy

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | privacy/notice | public | `locale=en\|hi` | `{id, version, locale, title, bodyMd, publishedAt, availableLocales, purposes[], grievanceOfficer}` |
| GET | privacy/consents | user | – | `{data: [{purposeKey, label, description, legalBasis, required, granted, grantedAt?, withdrawnAt?}]}` |
| POST | privacy/consents | user | `{purposeKeys[], noticeVersion?, channel?: app\|web}` | `{data: Consent[]}` |
| DELETE | privacy/consents/:purposeKey | user | – | `{data: Consent[]}` |
| POST | privacy/requests | user | `{type: access\|correction\|erasure\|grievance, details}` | Dsr + `jobId?` |
| GET | privacy/requests | user | – | `{data: Dsr[]}` |
| GET | privacy/guardian | user | – | guardian status |
| POST | privacy/guardian-consents | user | guardian consent body | guardian consent |

## Admin

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | admin/overview | admin, perm:report.read | – | overview |
| GET | admin/reports/overview | admin, perm:report.read | – | AdminOverviewDto |
| GET | admin/creators | admin, perm:creator.read | `q, tier[], language[], state, city, cityTier[], category[], min/maxEngagement, min/maxAvgViews, rateMin, rateMax, minTrust, premium, kycStatus`, page params | list of CreatorAdmin |
| GET | admin/creators/:id | admin, perm:creator.read | – | CreatorAdmin detail |
| PATCH | admin/creators/:id | admin, perm:creator.update | `{premium?, tierOverride?, notes?, flags?}` (strict) | CreatorAdmin |
| POST | admin/creators/:id/reveal-contact | admin, perm:creator.read_contact, step-up | `{reasonCode, note?}` | revealed contact |
| GET | admin/creators/:id/trust | admin, perm:creator.read | – | TrustBreakdown |
| POST | admin/creators/:id/trust/override | admin, perm:trust.override | `{score, reason}` | TrustBreakdown |
| DELETE | admin/creators/:id/trust/override | admin, perm:trust.override | – | TrustBreakdown |
| POST | admin/creators/:id/trust/recompute | admin, perm:trust.override | – | TrustBreakdown |
| GET | admin/intel/tier-benchmarks | admin, perm:report.read | – | benchmarks |
| GET | admin/intel/hashtags/budget | admin, perm:report.read | – | budget |
| POST | admin/intel/hashtags/search | admin, perm:report.read | `{tag}` | research result |
| POST | admin/intel/house-accounts | admin, perm:role.manage | `{label, igUserId, username, accessToken, tokenExpiresAt?}` | house account |
| GET | admin/brands | admin, perm:brand.read | `q, verified, status, category`, page params | list |
| POST | admin/brands | admin, perm:brand.create | `{name, legalName?, gstin?, category, city?, state?, website?, about?, logoKey?, billingEmail?, owner:{name?, email}, verified?}` (strict) | brand |
| GET | admin/brands/:id | admin, perm:brand.read | – | brand detail |
| PATCH | admin/brands/:id | admin, perm:brand.update | partial (strict) | brand |
| POST | admin/brands/:id/verify | admin, perm:brand.verify | – | brand |
| GET | admin/campaigns | admin, perm:campaign.read | `q, brandId, status, type, managed`, page params | list of Campaign |
| POST | admin/campaigns | admin, perm:campaign.create | `{brandId, …campaign, publish?, campaignRequestId?}` (strict) | Campaign |
| GET | admin/campaigns/:id | admin, perm:campaign.read | – | Campaign |
| PATCH | admin/campaigns/:id | admin, perm:campaign.update | partial (strict) | Campaign |
| GET | admin/campaign-requests | admin, perm:campaign_request.manage | `status: open\|in_progress\|done\|rejected, brandId`, page params | list |
| PATCH | admin/campaign-requests/:id | admin, perm:campaign_request.manage | `{status, campaignId?, note?}` | request |
| GET | admin/approvals | admin, perm:application.read | `campaignId, brandId, status`, page params | list of Application |
| GET | admin/applications/:id | admin, perm:application.read | – | Application |
| POST | admin/applications/:id/approve, /shortlist, /reject | admin, perm:application.decide | `{reason?}` | Application |
| GET | admin/execution | admin, perm:application.execute | `stage, campaignId, brandId, limit` | `{stages:[{stage, total, items: Application+{deadline, daysLeft, overdue}}]}` |
| PATCH | admin/applications/:id/stage | admin, perm:application.execute | `{status, note?, liveLink?}` | Application |
| GET | admin/kyc | admin, perm:kyc.read | `status`, page params | list `{creatorId, name, handle, avatarUrl, tier, city, overallStatus, submittedAt, docs}` |
| GET | admin/kyc/:creatorId | admin, perm:kyc.read | – | KYC detail |
| POST | admin/kyc/:creatorId/documents/:type/view-url | admin, perm:kyc.view_document, step-up | – | `{url, expiresAt}` |
| POST | admin/kyc/:creatorId/approve, /reject | admin, perm:kyc.decide | `{reason?}` | KYC detail |
| GET | admin/payouts | admin, perm:payout.read | `status, creatorId, batchId`, page params | list |
| POST | admin/payouts/:id/retry | admin, perm:payout.release, step-up | – | payout |
| GET | admin/payout-batches | admin, perm:payout.read | `status`, page params | list |
| POST | admin/payout-batches | admin, perm:payout.batch | `{payoutIds?, dueBefore?, note?}` | batch (422 NO_ELIGIBLE_PAYOUTS) |
| POST | admin/payout-batches/:id/release | admin, perm:payout.release, step-up | – | batch |
| GET | admin/discrepancies | admin, perm:discrepancy.manage | `status: open\|resolved\|waived`, page params | list |
| POST | admin/discrepancies | admin, perm:discrepancy.manage | `{applicationId, note (min 3), creatorRatePaise?, declaredRatePaise?}` | discrepancy |
| POST | admin/discrepancies/:id/resolve | admin, perm:discrepancy.manage | `{creatorRatePaise, declaredRatePaise, note?}` | discrepancy |
| POST | admin/discrepancies/:id/waive | admin, perm:discrepancy.manage | `{note?}` | discrepancy |
| GET | admin/fee-rules | admin, perm:fee_rule.manage | `brandId?` | `{agencyPaid, agencyBarter, creatorPayout, gst, tds}` (bps values) |
| PUT | admin/fee-rules | admin, perm:fee_rule.manage | `{agencyPaid?:{percentBps}, agencyBarter?, creatorPayout?, gst?, tds?, brandId?}` | same view |
| GET | admin/integrations | admin, perm:integration.manage | – | `[{capability, enabled, primaryProvider, fallbackProvider, mode, config, updatedAt, providers:[{key, configured, healthy, lastCheckedAt, lastError}]}]` |
| PUT | admin/integrations/:capability | admin, perm:integration.manage, step-up | `{enabled, primaryProvider, fallbackProvider?, mode, config?}` | setting |
| POST | admin/integrations/:capability/test | admin, perm:integration.manage | – | `{capability, mode, results:[{key, configured, healthy, latencyMs?, error?}]}` |
| GET | admin/invoices | admin, perm:invoice.read | `status, campaignId, brandId`, page params | list |
| POST | admin/invoices | admin, perm:invoice.manage | `{campaignId, dueDays?, notes?}` | invoice |
| POST | admin/invoices/:id/void | admin, perm:invoice.manage | `{reason?}` | invoice |
| POST | admin/invoices/:id/credit-notes | admin, perm:invoice.manage | `{amountPaise, reason, gstInclusive?}` | credit note |
| POST | admin/invoices/:id/pdf | admin, perm:invoice.read | – | Job |
| POST | admin/brands/:brandId/payment-links | admin, perm:invoice.manage | `{invoiceId?, amountPaise?, description?, expireInDays?}` | link |
| POST | admin/brands/:brandId/virtual-account | admin, perm:invoice.manage | – | virtual account |
| GET | admin/brands/:brandId/billing | admin, perm:invoice.read | – | billing summary |
| POST | admin/penalties/:id/refund | admin, perm:discrepancy.manage+invoice.manage, step-up | – | refund |
| GET | admin/permissions | admin, perm:role.manage | – | permissions |
| GET, POST | admin/roles | admin, perm:role.manage (POST step-up) | `{key?, name, description?, permissions[]}` | role(s) |
| PATCH, DELETE | admin/roles/:id | admin, perm:role.manage, step-up | `{name?, description?, permissions?}` | role |
| GET | admin/staff | admin, perm:staff.manage | `q, roleId, includeDisabled`, page params | list |
| POST | admin/staff | admin, perm:staff.manage, step-up | `{email, name?, roleIds[], title?, department?}` | staff invite |
| PATCH | admin/staff/:id | admin, perm:staff.manage, step-up | `{roleIds?, disabled?, title?, department?}` | staff |
| GET | admin/audit | admin, perm:audit.read | `entityType, entityId, actorId, action, from, to`, page params | list |
| GET | admin/audit/verify | admin, perm:audit.read | `fromId, limit` | chain verification |
| GET | admin/moderation | admin, perm:moderation.manage | `status: pending\|allowed\|masked\|struck, entityType, userId`, page params | list |
| POST | admin/moderation/:id/resolve | admin, perm:moderation.manage | `{action: allow\|mask\|strike, note?}` | result |
| GET | admin/dsr | admin, perm:dsr.manage | `status, type`, page params | list |
| POST | admin/dsr/:id/complete | admin, perm:dsr.manage, step-up | `{resolution?, reject?, corrections?}` | Dsr |
| GET | admin/guardian-consents | admin, perm:dsr.manage | query | list |
| POST | admin/guardian-consents/:id/verify, /reject | admin, perm:dsr.manage | decision body | consent |
| GET, POST | admin/incidents | admin, perm:dsr.manage | query / incident body | list / incident |
| GET, PATCH, DELETE | admin/incidents/:id | admin, perm:dsr.manage | patch body | incident |
| POST | admin/incidents/:id/notify-users | admin, perm:dsr.manage, step-up | – | job |

## Webhooks (public, raw body)

`POST webhooks/razorpay` · `POST webhooks/razorpayx` · `POST webhooks/cashfree` · `POST webhooks/cashfree-payouts` · `POST webhooks/kyc/:provider` (cashfree\|signzy\|idfy) · `POST webhooks/meta/deauthorize` · `POST webhooks/meta/data-deletion` · `GET webhooks/meta/data-deletion/status?code=`
