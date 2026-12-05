> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — marketplace module

Owner: marketplace agent. Code: `backend/src/modules/marketplace/**`, schema `backend/prisma/schema/marketplace.prisma` (core's models kept as they were; only the comments were removed, per CONTRACT §12), tests `backend/test/marketplace/**` (not run yet).

`MarketplaceModule` imports `IntelModule`, which gives it `MetricsService` and `ReportsService`. IntelModule does not import marketplace, so the two modules do not depend on each other in a loop.

## Endpoints (all under /v1)
- Creator (`@Kinds('creator')`): `GET|PATCH creator/profile`, `GET|PUT creator/settings`, `GET|POST|DELETE creator/blocked-brands[/:brandId]`, `GET creator/dashboard`, `GET creator/credits`, `GET|POST creator/portfolio`, `PATCH|DELETE creator/portfolio/:id`, `GET portfolio-templates`.
- Campaigns (creator): `GET campaigns`. This list is live campaigns with the deadline still ahead, filtered to campaigns the creator is eligible for. It hides any brand the creator blocked and any brand that blocked the creator. Each item has `hasApplied`. Also `GET campaigns/:id` and `POST campaigns/:id/apply`.
- Creator applications: `GET creator/applications`, `GET creator/applications/:id` (includes metrics), `POST .../withdraw`, `POST .../submissions`, `GET .../metrics`.
- Brand (`@Kinds('brand_member')` + `@BrandScoped()` + `@RequirePermissions`): `brand/campaigns` CRUD, `/:id/{publish|pause|resume|close}`, `GET|PUT /:id/delegation`, `GET /:id/posts`; `GET|POST brand/campaign-requests`; `GET brand/applications`, `GET brand/applications/:id`, `POST brand/applications/:id/{approve|shortlist|reject}`, `POST brand/applications/bulk` → `{updated, failed}`; `GET|PATCH brand/profile`; `GET|PUT brand/settings`; `GET|POST|DELETE brand/blocked-creators`; `GET brand/team`, `POST brand/team/invites`, `POST brand/team/invites/:id/resend`, `DELETE brand/team/invites/:id`, `PATCH|DELETE brand/team/:memberId`.
- `POST brand/invites/accept {token, name?, phone?}` is `@Public` and reads `@OptionalUser`. It returns `{brandId, brandName, role, userId, nextStep: 'sign_in'|'set_password'|'refresh_session'}`. When the invitee has no account, the endpoint creates a `brand_member` user with no password. The client should then send that user through `POST auth/password/forgot` to set one. **Core:** if you would rather issue a password at accept time, expose a password hasher.
- Admin moderation routes belong to the admin group (`AdminModerationService`). `ModerationService.list/resolve/revealOriginal` are exported so that group can reuse them.

## Exported services
| Service | Methods |
|---|---|
| `CreatorsService` | `getPublic(creatorId, withPortfolio?)` → brand-safe `CreatorPublic` (via BrandPrismaService), `getProfile(user)`, `buildProfile(creatorId)` → self `CreatorProfile` (contact from the encrypted vault), `updateProfile`, `getSettings`, `updateSettings`, `listBlockedBrands`, `blockBrand`, `unblockBrand`, `dashboard(user)` (delegates to intel `ReportsService.creatorDashboard`), `getCredits(user)` |
| `BrandsService` | `getProfile`, `updateProfile` (logo/cover upload keys, `about` is moderated), `getSettings`, `updateSettings`, `listBlockedCreators`, `blockCreator`, `unblockCreator` |
| `CampaignsService` | `creatorContext(creatorId)`, `checkEligibility(campaign, ctx)`, `listForCreator`, `getForCreator`, `listForBrand`, `getForBrand`, `loadBrandCampaign(actor, id, tx?)`, `create`, `update`, `publish`, `pause`, `resume`, `close`, `getDelegation`, `putDelegation`, `createRequest`, `listRequests`, `posts` |
| `ApplicationsService` | `apply`, `listForCreator`, `getForCreator`, `withdraw`, `submit`, `metricsForCreator`, `listForBrand`, `getForBrand`, `decideForBrand`, `bulkForBrand`, `decide(id, action, reason, {userId, kind:'brand'|'velvet'|'system', brandId?})` → result, then `finishDecision(result, reason, actorUserId, ip?)`. Admin should call `decide` with `kind:'velvet'` and no `brandId`, then call `finishDecision`. |
| `CreditsService` | `ensureWallet`, `lockWallet(tx, creatorId)` (`SELECT … FOR UPDATE` plus a lazy monthly top-up), `debit(tx, wallet, n, {label, idempotencyKey})`, `credit(tx, wallet, n, {reason, …})`, `refundApplication(tx, creatorId, applicationId, n, label)`, `grant(creatorId, n, label, actor, idemKey)` (reason `bonus`), `adjust(creatorId, delta, …)` (reason `admin_adjust`), `setMonthlyAllowance(creatorId, n, actor)`, `monthlyReset()`, `getCredits(creatorId)` |
| `ModerationService` | `inspect(text, opts?)` (pure), `record(inspection, entityType, entityId, field, userId, tx?)`, `scan(entityType, entityId, field, text, {userId, options, tx})`, `activeStrikes(userId)`, `list({status, entityType, page, pageSize})`, `resolve(id, 'allow'|'mask'|'strike', actor, note?)` (`allow` puts the original text back on the entity), `revealOriginal(id, actor)` (audited) |
| `PortfolioService` | `list(creatorId)`, `listMine`, `templates`, `create`, `update`, `remove` |
| `TeamService` | `team`, `invite`, `resend`, `revoke`, `changeRole`, `remove`, `accept` |
| `MediaService` | `attachPublic(userId, key, purpose, entityType, entityId, tx?)` → `{key, url}`, `release(key, tx?)` |
| `MarketplaceNotifier` | `toUser`, `toCreator`, `toBrand(brandId, input, roles?)`, `toStaffWithPermission(permission, input)` |

## Rules implemented
- **Credit cost** is 25–50, based on the budget per slot (product value for barter): under ₹5k → 25, ₹15k → 30, ₹30k → 35, ₹60k → 40, ₹1L → 45, otherwise 50. It is recalculated on edit unless the campaign is live. Credits come only from the free monthly allowance; there is no purchase path.
- **Apply** runs in one transaction:
  1. Lock the wallet row and top up the monthly allowance if a new IST month has started.
  2. Re-check that the campaign is live and has slots left.
  3. Debit the ledger with idempotency key `apply:{campaignId}:{creatorId}`.
  4. Create the application and its `Applied` event, and increment `applicantsCount`.
  5. If the delegation rules allow auto-approve (minEngagement/minFollowers/minTrustScore), claim a slot and set the status to `shortlisted`. This adds the events "Shortlisted (auto-approved)" and "Handed to execution".
  6. Record moderation for the note.

  Errors: 402 `INSUFFICIENT_CREDITS`, 409 `ALREADY_APPLIED` (also raised on a unique-constraint race), 422 `NOT_ELIGIBLE` with `details.failures`, 409 `CAMPAIGN_CLOSED`.
- **Withdraw** refunds credits only from `applied` (before review), with idempotency key `refund:{applicationId}`. Withdrawing from `shortlisted` frees the slot.
- **Shortlist / approve** claims a slot atomically (409 `SLOTS_FULL` if none is left). It writes the event "Handed to execution", notifies the creator (push + email), and notifies admin staff whose role grants `application.execute`. **Reject** frees the slot if the application was shortlisted. Credits are not refunded on reject.
- **Brand roles:** `owner` and `campaign_manager` decide and edit; `analyst` is read-only; `finance` can read campaigns only. Team management is owner-only, and the last owner cannot be demoted or removed (409 `LAST_OWNER`). A role change or removal clears the `brand-member:{brandId}:{userId}` cache used by BrandScopeGuard.
- **Submissions:**
  1. The URL is checked with intel's `parsePostUrl` (only Instagram post/reel and YouTube links; otherwise 422 `INVALID_POST_URL`).
  2. An `application_submissions` row is created, plus a `tracked_posts` row with the canonical URL (intel's handler reuses this row).
  3. The application status becomes `content_submitted`.
  4. The job is enqueued to queue `metrics`, job `track-post`, with `{applicationId, url, submissionId}` and jobId `track-post-{submissionId}`.
- **Moderation:**
  - Scanning uses `scanContact` from `@velvet/shared`.
  - When the result is `mask`, the text is auto-masked and a `moderation_items` row is written with status `masked`. A `user_violations` row with strike 0 is added as a warning.
  - When the result is `review`, the text is stored masked and the item status is `pending`. This adds strike 1 and increments `creators.strikes`.
  - The original text is stored only encrypted (`originalEnc`).
  - Fields scanned: application notes, submission captions, campaign title/guidelines/deliverables, campaign-request briefs, creator bio, portfolio title/brandName, and brand `about`. The brand's own handles and website domain are allow-listed.
  - Escalation on resolve: 3 active strikes trigger a warning; 5 suspend the user and revoke sessions.
- **Contact-leak:** every brand response maps creators through `toCreatorPublic` and `CREATOR_PUBLIC_SELECT`, read through `BrandPrismaService`. Brand responses never include email, phone, whatsapp, socials or `ratePaise`.

## For backend-core
- **Queue:** `queues.ts` has no `credits` queue. The `credit-reset` handler is registered on `reconcile`, and the scheduler `credits-monthly-reset` runs `5 0 1 * *` Asia/Kolkata. If you add a `credits` queue, change `CREDITS_QUEUE` in `credits/credits.service.ts`.
- **Global providers:** marketplace injects `CacheService`, `ConfigService`, `CryptoService`, `MailService`, `StorageService`, `QueueService`, `JobRegistry`, `AuditService` and `NotificationService`. All of them must come from global modules.
- **E2E tests:** `test/marketplace/fixtures.ts` boots `AppModule` with `FastifyAdapter` and prefix `v1`. It mints tokens with `TokenService.signAccess` after creating an `AuthSession`, and needs `DATABASE_URL`, `JWT_PRIVATE_KEY` and Redis.
