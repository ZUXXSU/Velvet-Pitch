> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — admin + privacy modules

## Modules
- `backend/src/modules/admin/admin.module.ts` → `AdminModule` (imports `PrivacyModule`; uses `PrismaService` directly, no hard dependency on Marketplace/Money/Intel providers).
- `backend/src/modules/privacy/privacy.module.ts` → `PrivacyModule`, re-exports `PrivacyService`, `AdultOrGuardianGuard`, `RequireAdultOrGuardian`.

## For other modules
- Minors gate: `import { RequireAdultOrGuardian } from '../privacy/privacy.module.js'` and put `@RequireAdultOrGuardian()` on creator apply / payout endpoints; import `PrivacyModule` in that module. Or call `PrivacyService.isMinorBlocked(userId)`. Age comes from `users.date_of_birth`, falling back to `creators.is_minor`.
- Payout on completion: `PATCH admin/applications/:id/stage {status:'completed'}` calls MoneyModule `PayoutsService.createForApplication|createFromApplication|createPayoutForApplication|createForCompletedApplication(applicationId, actorId)` if present (resolved via ModuleRef from `src/modules/money/payouts/payouts.service.ts`), else enqueues queue `payouts` job `create-payout {applicationId, actorId}` (jobId `create-payout-<applicationId>`). **Money: register a handler for this job.**
- Consent: `PrivacyService.hasConsent(userId, purposeKey)`; intel should check `social_insights`, analytics code `analytics`.

## Seed (backend-core)
`backend/prisma/seed/privacy.seed.ts` exports `seedPrivacy(prisma)` — notice v1 (en + hi, `isCurrent`), purposes `account, kyc_payouts, social_insights, analytics, marketing`, retention policies (upsert on `entity+fieldGroup`). Call it from the main seed.

## Schema changes (merged into core stubs)
- privacy.prisma: `PrivacyNoticeVersion.title`; `ConsentRecord.action, createdAt` (append-only: withdrawal = new row); `DsrRequest.slaDueAt, acknowledgedAt, exportJobId, legalHold, evidence`; `RetentionPolicy.notifyUser, description`; `GuardianConsent.guardianEmailEnc, guardianPhoneEnc, status, verifiedById, rejectReason, updatedAt`; `SecurityIncident.dataCategories, affectedUserIds, consequences, mitigation, userActions, resolvedAt, updatedById, deletedAt`; new `LegalHold`, `RetentionLog`.
- admin.prisma: new `PiiAccessLog`, `StaffInvite`, `CreatorAdminMeta`.

## Endpoints added beyond CONTRACT §3
- `GET admin/applications/:id`, `GET privacy/consents`, `GET privacy/guardian`, `POST privacy/guardian-consents`, `GET admin/guardian-consents`, `POST admin/guardian-consents/:id/{verify|reject}`, `GET|POST admin/incidents`, `GET|PATCH|DELETE admin/incidents/:id`, `POST admin/incidents/:id/notify-users`, `GET admin/audit/verify`.
- Campaign request status mapping: API `open|in_progress|done|rejected` ↔ DB `new|in_progress|converted|rejected`.

## Jobs (queue `retention`)
`retention-sweep` (scheduler 02:30 IST), `consent-withdrawn {userId,purposeKey}`, `dsr-access-export {dsrId,userId,jobId}`, `incident-notify {incidentId}`.

## Mail
Core `MailService` templates are inline (`templates.ts`); privacy mails use template `generic`; invites use `brand_invite` / `staff_invite`. `backend/templates/email/privacy-*.html` hold the reference HTML copies.

## Config
Optional env `STAFF_EMAIL_DOMAINS` (comma list) restricts staff invites to Google Workspace domains; unset = any domain. Not in core env schema yet.

## Integrations
`admin/integrations*` (CONTRACT §9) is owned by money (`modules/money/integrations`); not registered here.
