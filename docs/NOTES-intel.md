> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — intel module

Owner: intel agent. Code: `backend/src/modules/intel/**`, schema `backend/prisma/schema/intel.prisma`, views `backend/prisma/sql/intel_views.sql`, tests `backend/test/intel/**`.

## Schema (merged with backend-core's initial models)
Core models, enums, relations and field names are preserved (`SocialAccount`, `OauthToken`, `ProfileSnapshot`, `TrackedPost`, `PostMetricSnapshot`, `CampaignMetricsDaily`, `TrustScore`, `MediaPost`, `MediaHashtag`, `HashtagQuery`, `ApiUsage`). Intel added fields only, plus new models:
- `FollowerDaily` (`follower_daily`), `MediaCommentSample` (`media_comments_sample`, usernames HMAC-hashed), `HouseAccount` (`house_accounts`), `ApiQuotaState` (`api_quota_state` — live pause state; `api_usage` stays the per-call log), `TrustOverride` (`trust_overrides`), `TierBenchmark` (`tier_benchmarks`), `MetaDeletionRequest` (`meta_deletion_requests`).
- `TrustScore.score` is now nullable (null = unverified); `seq` is the per-creator run number (`@@unique([creatorId, seq])`); `version` holds the model version (`rules-v1` / `override`).
- `ProfileSnapshot.engagementRate` and `PostMetricSnapshot.engagementRate` are **percent** (same unit as `creators.engagement_rate`).
- `CampaignMetricsDaily` rows hold **cumulative** campaign totals as of that IST day (latest snapshot per tracked post, summed). Daily deltas are derived in reports.

Materialized views: run `psql "$DATABASE_URL" -f backend/prisma/sql/intel_views.sql` after migrations (idempotent drop+create). Needs a migration/deploy hook in backend-core/infra.

## Env keys (read directly from process.env in `intel.config.ts`)
Base URLs (CONTRACT §10, real defaults): `INSTAGRAM_OAUTH_BASE`, `INSTAGRAM_API_BASE`, `INSTAGRAM_GRAPH_BASE`, `FACEBOOK_GRAPH_BASE`, `GOOGLE_OAUTH_BASE`, `GOOGLE_TOKEN_URL`, `GOOGLE_REVOKE_URL` (new, default https://oauth2.googleapis.com/revoke), `YOUTUBE_API_BASE`, `YOUTUBE_ANALYTICS_BASE` (default https://youtubeanalytics.googleapis.com/v2).
Credentials: `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET` (fall back to `META_APP_ID`/`META_APP_SECRET`), `META_APP_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `YOUTUBE_API_KEY`.
New optional: `INSTAGRAM_GRAPH_VERSION` (v23.0), `FACEBOOK_GRAPH_VERSION` (v23.0), `YOUTUBE_DAILY_QUOTA` (9000), `APP_SOCIAL_CALLBACK_DEEPLINK` (velvetpitch://socials/callback), `SOCIAL_STATE_SECRET` (falls back to META_APP_SECRET), `INTEL_SCHEDULE_CRONS` (true), `INTEL_POLL_BATCH` (200), `INTEL_POLL_CONCURRENCY` (8). Please add these to the env schema / `.env.example`.
OAuth redirect URIs to register: `${PUBLIC_API_URL}/v1/social/instagram/callback`, `${PUBLIC_API_URL}/v1/social/youtube/callback`. Meta callbacks: `/v1/webhooks/meta/deauthorize`, `/v1/webhooks/meta/data-deletion` (status page `/v1/webhooks/meta/data-deletion/status?code=`). The Meta webhooks need form-urlencoded body parsing (`@fastify/formbody`) — JSON and raw string bodies are also accepted.

## Endpoints
- `GET creator/socials`, `POST creator/socials/:platform/connect` → `{authUrl}` (header `X-Client: web` makes the callback redirect to `${PUBLIC_WEB_URL}/settings/socials/`, otherwise to the app deep link with `?platform&status=connected|error&reason`), `DELETE creator/socials/:platform`, `GET social/:platform/callback` (@Public, 302).
- `GET creator/hashtags` → Hashtags DTO (`lift` is a ratio: 0.12 = +12 %).
- `GET brand/reports/dashboard?range=7d|30d|90d|all`, `GET brand/reports/campaigns` (scoped to `user.brandId`; `ctr` is 0 — click data is not available via Instagram Login / YouTube APIs). `weeklyReach.day` is `YYYY-MM-DD`.
- `GET admin/reports/overview` (`report.read`).
- `GET admin/creators/:id/trust` (`creator.read`), `POST admin/creators/:id/trust/override {score, reason}` (`trust.override`, audited), extra: `DELETE admin/creators/:id/trust/override`, `POST admin/creators/:id/trust/recompute` (`trust.override`), `GET admin/intel/tier-benchmarks` (`report.read`).
- Hashtag research: `GET admin/intel/hashtags/budget`, `POST admin/intel/hashtags/search {tag}` (`report.read`), `POST admin/intel/house-accounts {label, igUserId, username, accessToken, tokenExpiresAt?}` (`role.manage`).
- The admin agent must not register the same admin routes.

## Jobs (registered in `IntelJobsRegistrar.onModuleInit`)
| queue | name | schedule (IST, via `JobRegistry.registerScheduler`) |
|---|---|---|
| metrics | `track-post` | on demand — **marketplace enqueues** `{ applicationId, url, submissionId? }` on `POST creator/applications/:id/submissions` |
| metrics | `metrics-poll` | every 5 min |
| metrics | `profile-sync` | 01:00 fan-out; `{ socialAccountId }` for one account (also enqueued on connect) |
| metrics | `token-refresh` | 04:00 |
| trust | `trust-nightly` | 02:00; `{ creatorId }` recomputes one creator |
| trust | `tier-benchmarks` | 00:30 on the 1st (seeds inserted on boot via `createMany skipDuplicates`) |
| hashtags | `hashtag-refresh` | 03:30 |

## Exported services (IntelModule exports)
`SocialService` (`linkYouTubeHandle(creatorId, handle)` for signup), `MetricsService` (`trackPost`, `getApplicationMetrics(applicationId)` → PostMetrics for `creator/applications/:id/metrics`, `campaignPosts(campaignId)` for `brand/campaigns/:id/posts`), `TrustService` (`getBreakdown`, `override`, `computeForCreator`, `creatorSummary` with top-2 hints), `ReportsService` (`creatorEarningsMonthly(creatorId, months)`, `creatorDashboard(creatorId)` → CreatorDashboard; `timeSavedHours` = 6 h per completed campaign), `HashtagService`.

## Behaviour notes
- First metrics on a tracked post set the application `live` (from `content_submitted`/`shortlisted`) + an `application_events` row; `liveLink` is set at registration.
- Trust v1 = research 08 §3 exactly: A1–A6 robust z vs `tier_benchmarks` (platform + tier), reliability with prior 70 (k = 3), freshness 1 → 0.85 (7–30 days, frozen when stale), ±10/day limit, band hysteresis (2 pts), caps (fraud → 30 via creator flag `fraud_upheld`, ≥2 unexplained spikes/90d → 55, no token → unverified). Component weights in the DTO are effective weights (sum = 1). Brand rating is not in the schema yet, so the rating term uses the neutral 70.
- Hashtag regex: `#[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*` — a superset of `#[\p{L}\p{N}_]+` that keeps Indic combining marks.
- YouTube: Data API calls cost 1 unit each, logged in `api_usage`; budget per Pacific day; 403 quotaExceeded pauses until reset. Instagram: per-account token bucket + `X-Business-Use-Case-Usage`/`X-App-Usage` back-off; codes 4/17/32/613/80002 pause the scope.
- Instagram token 190 / Google `invalid_grant` → `reauth_required` + push/email notification (at most every 3 days).
- No mock paths: only real adapters with overridable base URLs (CONTRACT §11).
