> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — client stitch (web + Flutter ↔ backend)

The route inventory is in `docs/API.md`, built from every `backend/src/**/*.controller.ts`. Nothing was built, type-checked or tested.

## Web: `frontend/packages/api-client`

### Types
Changed to match the backend:
- `BillingSummary`
- `CheckoutOrder`: added `invoiceId`, `invoiceNumber`, `mode`, and `razorpay.{name, description, prefill}`.
- `PaymentVerifyResult`: status is now `paid|processing|failed`, plus `provider` and `orderId`.
- `PaymentsConfig`: added `scriptUrl` and `cashfreeMode`.
- `BrandProfile`, `BrandSettings`, `CampaignPost` (now the backend `TrackedPost`) and `PrivacyNotice`.
- `Lookups.cities[].tier` is now a number.
- `CreatorPublic.trustScore` is now nullable; `TrustBadge` accepts null.
- `city` is now optional.
- `Invoice` has the extra money fields.
- `ExportRequest` gains `reasonCode`, and `fields` is now optional.

New types:
- `BrandProfileUpdate`, `BrandSettingsUpdate`, `BlockedCreator`, `BulkDecisionResult`
- `BrandCampaignRequest`, `InviteAcceptInput`, `InviteAcceptResult`, `NotificationList`
- `ConsentState`, `PrivacyRequest`

### Brand endpoints
- `campaignPosts` and `campaignReports`: the backend returns plain arrays, so the client paginates and sorts them locally and still returns `ListResponse`.
- Blocked creators: the response is now `BlockedCreator[]`, and blocking accepts an optional `reason`.
- Bulk decisions: the result is `{updated: id[], failed}` and the call accepts an optional `reason`.
- `acceptInvite`: takes the full body and returns `nextStep`. When `nextStep` is `refresh_session`, the hook calls `refreshSession()`.
- `campaignRequests()`: new list call.
- Team mutation return types are fixed.

### Other endpoints
- **Common**:
  - `notifications.list` returns `unread`, and the unread badge now uses it.
  - Mark-read return types are fixed.
  - Presign sends `fileName`.
  - Privacy: `notice(locale)`, `consents()`, consent results `{data}`, `createRequest` returns the DSR, and `listRequests` returns `{data}` with no meta.
- **Auth**: added `creatorSignup`, `setPassword` (`auth/password/set`) and `removeDevice` (`DELETE me/devices`). Fixed the `{ok}` return types.
- **Payments**: the checkout loads the `scriptUrl` from `payments/config`, falling back to the default URLs. It uses Razorpay's `name`, `description` and `prefill` from the pay response and treats `processing` as pending.

### Admin endpoints
- `createBrand` takes `{…, owner:{name?, email}}`, the same shape as `onboardBrand`. `ownerEmail` is gone.
- Campaign requests: statuses are mapped `converted↔done` and `closed↔rejected` in both directions.
- `execution` flattens `{stages}` into a `ListResponse`, and `pageSize` is sent as `limit`.
- `kycQueue` maps `name` to `creatorName`.
- Fee rules: `feeRules` and `updateFeeRules` convert between the backend bps view and the page's `FeeRule[]` rows. The rows are agencyPaid, agencyBarter (percent) and creatorPayout.
- `testIntegration` maps `{results}` to `IntegrationTestResult[]`, keeping configured providers only.
- `createPayoutBatch`, `createStaff`, discrepancy create/resolve and the new `waive` match the backend schemas. `createDiscrepancy` falls back to a default note, because the backend needs at least 3 characters.
- `completeDsr` accepts an optional body.
- `authExtraApi`: step-up, passkey, MFA and TOTP calls now use the canonical routes (`auth/step-up/options|verify`, `auth/mfa/webauthn/*`, `auth/mfa/totp/enable`, `auth/webauthn/register/*`). The backend-stitch alias routes still exist, too. Added `stepUpOptions`, `mfaTotpEnroll` and `mfaTotpEnrollVerify`.

## Web: `frontend/apps/brand`
- **Settings**: the notification toggles use the backend keys. The blocked list uses `BlockedCreator`. Profile saves send `null` to clear a field.
- **Billing**: the stat tiles use the real summary fields, and the verify `processing` state is handled.
- **Campaign posts tab**: uses the `TrackedPost` fields (`creatorName`/`creatorHandle`/`creatorAvatarUrl`/`url`/`status`).
- **Bulk toasts**: use `updated.length`.
- **Legal page**: shows the grievance-officer email; the notice has no `url`.

## Flutter: `velvet_pitch_app/lib/core`
- `InvoiceDraft.toJson` now sends `items:[{description, amountPaise}]`. The backend rejects the old `amountPaise`/`description` at the top level.
- `BillingSummary.fromJson` reads `paidThisMonthPaise` and `lastPayment.paidAt`.
- `PortfolioTemplate.id` now uses the template `key`. Portfolio export resolves templates by key or alias, not by uuid.
- **Settings**: the creator and brand settings repos flatten the nested backend settings into the dotted keys the screens use, and expand them again on PUT. `privacy.showInSearch` maps to `profileVisible`.
- **KYC**: mutations use the `KycOverview` returned by the backend, so there is no second GET.
- **Metrics**: `null` is handled.

### Not edited (owned by the Google sign-in agent)
- `HttpAuthRepository` and the session files. Their paths match the backend.
- For `auth/google`, the backend may reply with `{mfaRequired, mfaToken}`. `HttpAuthRepository.google` parses only `AuthTokens`, so it should use `LoginResult.fromJson`.

## Backend gaps
1. `GET brand/reports/campaigns` has no `range`, `sort` or pagination. The web client paginates locally and ignores `range`.
2. `GET brand/campaigns/:id/posts` is not paginated, and each item carries no `CreatorPublic` (cover, category).
3. Campaign-request status is reported inconsistently:
   - The brand side returns DB values (`new|converted`).
   - The admin side returns `open|done` (`rejected`/`in_progress` are shared).
   - `@velvet/shared` `CAMPAIGN_REQUEST_STATUSES` uses `new|converted`.
4. `GET brand/profile` has no `campaignsCount`, which the Flutter `BrandProfile` reads (it shows 0).
5. Brand settings have no "two-step approvals" setting, but Flutter has an `approvals.requireTwoStep` toggle. The backend drops the key.
6. The privacy notice has no public URL or `name` for the grievance officer (it returns the email only).
7. Admin fee rules: the API has no per-rule min/max or active flags. The UI's "Add rule" and "Remove rule" have no backend meaning, so only the three fixed rows are persisted. GST and TDS are not editable from the page.
8. `GET admin/execution` is not paginated (it uses `limit` per stage).
9. `@velvet/shared` has stale schemas that differ from what the controllers actually use:
   - `billingSummarySchema`, `paymentVerifyResultSchema` and `invoicePayResultSchema` do not match the money module's responses.
   - `portfolioExportBodySchema` expects a uuid `templateId`.
   - `consentsBodySchema` / `privacyNoticeSchema` do not match the privacy module.
10. `brand/reports/*` checks only the `brand_member` kind, with no permission check, unlike the other brand routes.
