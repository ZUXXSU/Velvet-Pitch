> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — backend stitch

Scope: `backend/**` and `packages/shared/**`, plus the root `.env.example`, `infra/modules/app-contract/main.tf`, `infra/contract/env.schema.json` and `infra/helm/velvet/values.yaml` (only `SCHEDULER_MODE` was added there). I only read and edited files. I did not run tsc, prisma, pnpm, tests or builds. The checks below used throwaway node scripts kept in the session scratchpad; none of them are in the repo.

## What was verified (no change needed)
- **Prisma (6 files, 101 models, 46 enums):**
  - No duplicate model or enum names, and no duplicate `@@map` names.
  - Every relation has its back side, and every `fields:`/`references:` entry exists.
  - Every enum default is a real enum value.
  - The files already contain no `//` or `///` comments.
- **Prisma use in code:** every `prisma.<model>` accessor matches a model. Field names in `where`, `select`, `include`, `data` and `orderBy` (followed recursively through relations) all exist. Raw SQL table names match the `@@map` names or the materialized views.
- **Imports:** every relative import and every `@velvet/shared` subpath import resolves to an existing file and an exported symbol. All of them use `.js` extensions, as NodeNext needs. The generated client lives at `src/generated/prisma`, which matches the generator output.
- **Dependency injection:** every constructor dependency is provided by its own module, by the global modules (Config, Cloud, Core) or by an imported module's exports.
  - Every controller is registered in a module.
  - `MarketplaceModule` imports `IntelModule`, and there is no cycle.
  - `app.module` imports all 6 modules.
- **Routes:** no two controllers register the same method and path (227 routes). Versioning is URI-based with default `1`; health and JWKS are version-neutral.
- **Mail:** every `MailService.send` template name exists in `templates.ts`, and the data keys match the placeholders.
- **Jobs:** every `JobRegistry` handler `(queue, name)` pair is unique. Every enqueue call has a registered handler. Each scheduler id is registered once.
- **Comments:** a scan of all TS/JS in `backend/` and `packages/shared/src`, plus the SQL and Prisma files, found no comments.
- **Push:** it already uses jose plus `GOOGLE_TOKEN_URL`, caches the token and calls `FCM_API_BASE`. There is no `google-auth-library` or `firebase-admin` in code or in `package.json`.
- **Incidents:** they are already served at `admin/incidents` (privacy `AdminPrivacyController`, `dsr.manage`).
- **Step-up:** `StepUpGuard` already returns 403 `STEP_UP_REQUIRED`.

## Fixes
1. **Privacy erasure.** The erasure transaction now runs `SET LOCAL velvet.allow_purge = 'on'` first (`privacy/erasure.service.ts`).
2. **Credits queue.** `CREDITS_QUEUE` moves from `reconcile` to `credits` (`marketplace/credits/credits.service.ts`).
3. **Scheduler mode.**
   - New config key `SCHEDULER_MODE=internal|external`, default `internal`, added to the env schema and `.env.example`.
   - `EXTERNAL_CRON_JOBS` is defined in `infra/queue/job-registry.ts`: `metrics-poll`, `token-refresh`, `trust-nightly`, `hashtag-refresh`, `credit-reset`, `payout-cycle`, `retention-sweep`.
   - In external mode the worker removes the BullMQ schedulers for those jobs (`QueueService.removeScheduler`). Cloud cron starts them as `JOB_NAME` one-shot runs instead.
   - Schedulers that have no cloud cron (profile-sync, tier-benchmarks, payout-reconcile, payment-reconcile, kyc-aadhaar-purge, core purges, audit-verify) stay internal in both modes.
   - In-code cron times now match `infra/contract/outputs.md` §6:
     - token-refresh 03:00
     - hashtag-refresh 04:00
     - payout-cycle 10:00
     - retention-sweep 01:00
     - trust-nightly 02:00 and credit-reset (1st, 00:05) were already correct.
   - metrics-poll stays every 5 minutes internally; it runs every 2 h externally.
   - Intel schedulers are always registered now, so `JOB_NAME` can find them. `INTEL_SCHEDULE_CRONS` is no longer read; `SCHEDULER_MODE` replaces it.
   - The infra app env and the helm values set `SCHEDULER_MODE: external`, and `infra/contract/env.schema.json` documents the key.
4. **Admin payout trigger.** It now calls `PayoutsService.onApplicationCompleted({applicationId})` directly. It gets the service with a static import plus `ModuleRef.get(..., {strict:false})`, so AdminModule still imports only `PrivacyModule`. It falls back to the `payouts:create-payout` queue. The money `applicationCompletedSchema` now accepts `actorId`, which the queued payload contains; before this, the strict schema rejected it.
5. **Invite accept.** `TeamService.accept` now returns `setPasswordToken` and `setPasswordExpiresAt`. It uses `PasswordService.issueSetPasswordToken` whenever `nextStep === 'set_password'`: for a new user, or for an existing user who has no password.
6. **Money pagination.** `pageArgs` and `listResult` now delegate to core `parsePage` and `toPage`.
7. **Config.**
   - Added to the env schema: `SIGNZY_WEBHOOK_SECRET`, `IDFY_WEBHOOK_SECRET`, `SEED_*`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_OFFICER_EMAIL` and `PRIVACY_NOTICE_URL`.
   - Added to `.env.example`: all of the above plus `SCHEDULER_MODE`.
   - `NODE_EXTRA_CA_CERTS` stays out of `.env.example` on purpose (the prod guard rejects it).
8. **Dependencies.** Added `@nestjs/testing` to backend devDependencies (the e2e fixtures import it). Every other imported package was already declared.
9. **Auth, MFA and step-up** (`core/auth/auth.controller.ts`, `mfa.service.ts`):
   - New `GET auth/mfa/devices` returns `[{id, type:'totp'|'passkey', name, createdAt, lastUsedAt?}]`.
   - New `DELETE auth/mfa/devices/:id` needs step-up. For admins it refuses to remove the last factor (409 `LAST_MFA_FACTOR`).
   - Alias routes from NOTES-web: `POST auth/step-up {code}`, `auth/step-up/passkey/options|verify {credential}`, `auth/mfa/passkey/options|verify {mfaToken, credential}`, `auth/mfa/totp/confirm`, `auth/mfa/passkeys/options` and `POST auth/mfa/passkeys {credential, name?}`. The canonical routes are unchanged, and the api-client already uses them.
   - Step-up verify returns `stepUpUntil` as well as `validUntil` (added to the shared `stepUpResultSchema`).
   - A wrong code during step-up now returns 400 instead of 401, so the web client does not log the user out.
10. **Admin execution stage.** `PATCH admin/applications/:id/stage` with the same status plus a `note` and/or `liveLink` writes an event and an audit row; it does not raise a transition error.
11. **Admin overview.** `GET admin/overview` now also returns `kpis`, `queues[{key,label,count}]` and `series` (applications per day, last 14 days), alongside the existing `counts` and `payoutsDuePaise`.
12. **KYC webhooks.** `POST webhooks/kyc/signzy|idfy` uses a secret per provider: `SIGNZY_WEBHOOK_SECRET` or `IDFY_WEBHOOK_SECRET`, falling back to `KYC_WEBHOOK_SECRET` for the provider named in `KYC_PROVIDER`. The signature header is `x-kyc-signature`, a hex HMAC-SHA256 of the raw body; `x-webhook-signature` and `x-signature` are still accepted. Dedupe in `webhook_events` and the `kyc_verifications` updates were already in place.
13. **Brand reports.**
    - `brand/reports/*` now requires `report.read` (every brand role has it).
    - `GET brand/reports/campaigns` accepts `range` (default `all`), `sort` (`title|reach|engagement|ctr|posts|cpePaise`, with `-` for descending), `page` and `pageSize`, and returns the list envelope.
14. **Campaign posts.** `GET brand/campaigns/:id/posts` is paginated (list envelope). Each item adds the brand-safe `creatorCoverUrl` and `creatorCategory` (shared `trackedPostSchema` extended).
15. **Campaign-request status.** One enum everywhere: `new|in_progress|converted|rejected`. Admin returns DB values and still accepts the legacy `open`/`done` on input.
16. **Brand profile.** `brand/profile` now returns `campaignsCount`.
17. **Brand settings.** They now include `twoStepApprovals` (default false), stored with the other settings and returned by GET and PUT.
18. **Privacy notice.**
    - It now returns `noticeUrl`, which is `PRIVACY_NOTICE_URL` or `${PUBLIC_WEB_URL}/privacy/`.
    - It returns `grievanceOfficer {name, email}` from config.
    - The DSR export uses the same config values.
19. **Fee rules.**
    - `PUT admin/fee-rules` accepts `minPaise`, `maxPaise` (nullable) and `active` on `agencyPaid`, `agencyBarter` and `creatorPayout`.
    - The min and max go into the existing `fee_rules.min_paise` / `max_paise` columns. `active` is stored as `params.enabled`; the row's `active` column still means "current version".
    - `GET` returns these fields too.
    - Agency fees are clamped, and a disabled rule charges 0. Creator commission is clamped through a new optional `commissionLimits` argument to `payoutBreakdown`. TDS finalisation pins the stored commission.
    - GST and TDS were already editable.
20. **Admin execution pagination.** `GET admin/execution` takes `page` and `pageSize` per stage; `limit` is still accepted. Each column returns `page`, `pageSize`, `hasMore` and `meta`.
21. **Stale shared schemas.** These now match the controllers: `invoicePayResultSchema`, `paymentVerifyResultSchema`, `billingSummarySchema`, `portfolioExportBodySchema` (string `templateId`, `itemIds` max 60, default `[]`), `consentsBodySchema` (`noticeVersion`, `channel`) and `privacyNoticeSchema` (`title`, `availableLocales`, purposes without the `granted` fields, `noticeUrl`, required `grievanceOfficer`).

## Unresolved / for others
- No migration exists yet for the schema as it now stands. Run `pnpm --filter @velvet/backend db:migrate:dev --name init` before first boot.
- Nothing was compiled. The checks above are static and heuristic; run `pnpm --filter @velvet/backend typecheck` and `prisma validate`.
- **Frontend.** Shared response schemas changed (billing summary, pay/verify, privacy notice, consents body), and `brand/reports/campaigns` and `brand/campaigns/:id/posts` now return `{data, meta}` instead of arrays. The api-client already handles both shapes for the two lists, according to `NOTES-stitch.md`.
- **Flutter.** Reports and posts are now list envelopes. Campaign-request status uses `new|converted` everywhere, and invite accept may return `setPasswordToken`.
