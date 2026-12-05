> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 14 — Local Social-Platform Emulators ("floci-like" `plugin/social`) (researched 2026-11-24)

Legend: [V] = verified against an official/primary page this session; [I] = inference / design choice / unverified.
Companion to `06-social-apis.md` (real API behaviour this mock must imitate).

## 0. TL;DR
- **No existing open-source tool emulates our exact surface** (IG Login OAuth + graph.instagram.com insights + FB-Login hashtag/Business Discovery + Meta signed_request webhooks + YouTube Data v3 + YouTube Analytics v2 + Google OAuth). Closest is **posthole** (MIT, alpha, Instagram publishing/OAuth only; no insights/hashtag/YouTube) [V].
- Generic tools (WireMock templates, Mockoon samples, Microcks) give **static** responses from old specs; they cannot do stateful OAuth codes→tokens, time-growing metrics, persona-scoped data, 30-hashtag/7-day windows or signed webhooks without writing as much code as a bespoke server.
- Meta test users / Graph API Explorer and Google OAuth Playground are **real-platform** tools — useful for a final smoke test against real APIs, not as offline emulators (Meta caps 10 test users per app and IG Login needs real pro accounts; Playground revokes refresh tokens after 24h unless own creds) [V].
- **Recommendation: build `plugin/social`** — one Node 24 + Fastify container, ~2–3k LOC TS, stateful (SQLite or in-memory + JSON seed), deterministic via seed + virtual clock, with fake consent pages, failure-scenario engine, and an admin inspector. Answers on real paths, routes by Host header; works in overlay mode (plugin env sets §10 base URLs to plugin ports) and transparent mode (`plugin/gateway` serves the real hostnames; base URLs stay at prod defaults). Main project contains zero mock code (CONTRACT §11).
- Optionally run **navikt/mock-oauth2-server** for *generic* OIDC tests, but our Google flow is simple enough to emulate inside the same container (keeps one container, persona-aware consent).

## 1. Survey of existing options

| Option | What it is | Fit for Velvet Pitch | Verdict |
|---|---|---|---|
| **posthole** (github.com/socialpyre/posthole) | Local mock of social platform APIs; Python 3.12/FastAPI + TS UI; Docker `ghcr.io/socialpyre/posthole`; MIT; per-endpoint failure modes (rate-limited, expired token, slow…) and named scenarios [V] | Instagram only; focus = OAuth + **publishing**; no insights, hashtag, Business Discovery, YouTube; alpha "APIs and UI may break" [V] | Borrow ideas (scenario toggles), don't adopt |
| **navikt/mock-oauth2-server** | Kotlin, MIT, scriptable OAuth2/OIDC server; `ghcr.io/navikt/mock-oauth2-server`; `/isalive`; token at `/{issuer}/token`; interactive login page [V] | Generic OIDC; paths differ from Google (`/o/oauth2/v2/auth`, `oauth2.googleapis.com/token`) and from Instagram's `data:[...]` token shape; no personas | Optional for generic auth tests; not for social |
| **WireMock API template library** (library.wiremock.org, >2k templates) | Static stubs incl. Instagram (last update 2015), YouTube Data v3, YouTube Analytics [V] | Stale (IG template predates Graph API), stateless, no growth curves | Reject (could use WireMock as engine but we'd reimplement all logic in templating) |
| **Mockoon samples** (mockoon.com/mock-samples) | Instagram, YouTube Data v3, YouTube Analytics samples generated from old OpenAPI specs [V] | Same issues; nice GUI | Reject |
| **Microcks** (CNCF sandbox) | Turns OpenAPI/Postman/AsyncAPI into live mocks; templating for dynamic responses [V] | Meta publishes no OpenAPI for IG Graph; heavy (Java + Mongo/Keycloak) | Reject (overkill) |
| **Meta test users / app roles / Graph API Explorer** | Simulated FB accounts (≤10 per app), testers, Explorer for queries & tokens [V] | Real network; IG Login needs real IG pro accounts; no deterministic failures; can't fire deauth webhooks on demand | Use only for pre-App-Review test calls & staging smoke |
| **Google OAuth Playground** | Get real tokens for YouTube Analytics with own creds (add `https://developers.google.com/oauthplayground` redirect) [V] | Real accounts, real quota | Use for staging smoke only |
| YouTube-operational-API (Benjamin-Loison) | PHP scraper fallback, not a mock [V] | — | N/A |

Conclusion: bespoke emulator is the cheapest path to *realistic, stateful, deterministic* tests; cf. LocalStack/floci philosophy (one container, real wire format, env-switchable endpoints).

## 2. Design: `plugin/social` (per CONTRACT.md §10–§11)

### 2.0 Placement constraints (binding)
- Lives at `plugin/social/` (pnpm package `@velvet-plugin/social`, own Dockerfile), started via `plugin/compose.plugin.yml`. **Nothing in `backend/`, Flutter, frontend or infra knows it exists**: no mock flags, no `if (mock)`, no mock-only config keys, no mock-only headers sent by adapters. Production images/CI deploy never reference `plugin/` (CI e2e may).
- It answers on the **real API paths** (`/oauth/authorize`, `/v23.0/me/media`, `/youtube/v3/videos`, `/v2/reports`, `/token`, …) and selects the emulated platform by **Host header** (virtual hosts), never by a path prefix — so the same adapter URL building works in both modes.

### 2.1 Shape & virtual-host routing
- Node 24, Fastify 5, TypeScript, `@fastify/formbody`, `@fastify/view` (eta) for consent/admin pages, seeded PRNG (mulberry32), optional `better-sqlite3` (`SOCIAL_STATE=memory|sqlite`).
- One process, one container. An `onRequest` hook resolves the **vhost** then dispatches to that vhost's Fastify sub-router (`fastify.register(igGraph, {prefix:''})` keyed by vhost via `constraints: { host }` — Fastify supports host-constrained routes natively):

| Vhost (real host) | Real paths served | Overlay-mode port (fallback when Host is `localhost`/service name) |
|---|---|---|
| `www.instagram.com` | `/oauth/authorize` (consent page), `/p/:shortcode/`, `/reel/:shortcode/` (fake public post pages for URL paste/preview) | 4601 |
| `api.instagram.com` | `/oauth/access_token` | 4602 |
| `graph.instagram.com` | `/access_token`, `/refresh_access_token`, `[/vNN.N]/me`, `/me/media`, `/{id}`, `/{id}/insights` | 4603 |
| `graph.facebook.com` | `[/vNN.N]/ig_hashtag_search`, `/{hashtag-id}/top_media|recent_media`, `/{ig-user-id}?fields=business_discovery…`, `/debug_token`, `/me/accounts`, `/oauth/access_token` | 4604 |
| `accounts.google.com` | `/o/oauth2/v2/auth` (consent page), `/.well-known/openid-configuration` | 4605 |
| `oauth2.googleapis.com` | `/token`, `/revoke`, `/tokeninfo` | 4606 |
| `www.googleapis.com` | `/youtube/v3/*`, `/oauth2/v3/certs` (JWKS for `GOOGLE_JWKS_URL`), `/oauth2/v3/userinfo` | 4607 |
| `youtubeanalytics.googleapis.com` | `/v2/reports` | 4608 |
| `social.plugin.localhost` (admin) | `/__admin`, `/__admin/*`, `/healthz` | 4600 |

- **Vhost resolution order:** (1) `X-Forwarded-Host` (set by `plugin/gateway` Caddy) → (2) `Host` header if it equals a known real host (or `<host>.social.plugin` network alias) → (3) local listening port map above → else 421 Misdirected Request listing known hosts.
- Note: `youtubeanalytics.googleapis.com` is also required (adapters call it) — add it to `plugin/gateway` host list alongside the seven hosts the coordinator listed.
- Graph version segment `/vNN.N/` optional and ignored. Exact real-world envelopes (§4). `EXPOSE 4600-4608`, `node:24-alpine`, non-root, healthcheck `GET :4600/healthz`.
- Absolute URLs the emulator emits (paging `next`, `permalink`, consent redirects) use the **requesting vhost origin**: `https://graph.instagram.com/...` in transparent mode, `http://localhost:4603/...` in overlay mode — derived from the incoming request, so no config drift.

### 2.2 Modes and the config values the plugin provides
Main-project keys (§10, defaults = production URLs; the plugin only supplies values):

| Key (main project) | Prod default | Overlay mode — `plugin/env/local.env` | Transparent mode — `plugin/env/transparent.env` |
|---|---|---|---|
| `INSTAGRAM_OAUTH_BASE` | `https://www.instagram.com` | `http://localhost:4601` (browser-facing) | unset (default) |
| `INSTAGRAM_API_BASE` | `https://api.instagram.com` | `http://social:4602` | unset |
| `INSTAGRAM_GRAPH_BASE` | `https://graph.instagram.com` | `http://social:4603` | unset |
| `FACEBOOK_GRAPH_BASE` | `https://graph.facebook.com` | `http://social:4604` | unset |
| `GOOGLE_OAUTH_BASE` | `https://accounts.google.com` | `http://localhost:4605` (browser-facing) | unset |
| `GOOGLE_TOKEN_URL` | `https://oauth2.googleapis.com/token` | `http://social:4606/token` | unset |
| `YOUTUBE_API_BASE` | `https://www.googleapis.com/youtube/v3` | `http://social:4607/youtube/v3` | unset |
| `YOUTUBE_ANALYTICS_BASE` | `https://youtubeanalytics.googleapis.com/v2` | `http://social:4608/v2` | unset |
| `GOOGLE_OIDC_ISSUER` / `GOOGLE_JWKS_URL` | `https://accounts.google.com` / `https://www.googleapis.com/oauth2/v3/certs` | `http://localhost:4605` / `http://social:4607/oauth2/v3/certs` | unset |
| `INSTAGRAM_APP_ID/SECRET`, `META_APP_SECRET`, `GOOGLE_CLIENT_ID/SECRET`, `YOUTUBE_API_KEY` | real | test creds (`plugin-ig-app`/`plugin-ig-secret`, `plugin-google-client`/`…secret`, `plugin-yt-key`) | same test creds |

- Transparent mode: `plugin/gateway` (CoreDNS resolves the real hostnames to Caddy; Caddy terminates TLS with the local CA and reverse-proxies to `social:4600` preserving `Host`/`X-Forwarded-Host`); app containers get `NODE_EXTRA_CA_CERTS` + gateway DNS; the browser (Flutter web / device) must trust the local CA for the consent pages. Base URLs stay at production defaults.
- Plugin-side env only (never read by main code): `SOCIAL_SEED=velvet`, `SOCIAL_CLOCK=real|virtual`, `SOCIAL_TIME_SCALE=1`, `SOCIAL_WEBHOOK_TARGET=http://api:3000/v1/webhooks/meta`, `SOCIAL_APP_SECRET`, `SOCIAL_CLIENTS` (client_id→secret→redirect URIs), `SOCIAL_STATE`, `SOCIAL_STRICT=true`, `SOCIAL_YT_QUOTA=10000`, `SOCIAL_BUC_CALLS_PER_HOUR`, `SOCIAL_APP_CALLS_PER_HOUR`, `SOCIAL_SEED_DIR=/seed`.
- Main-code rule (normal production hygiene, not mock-aware): adapters build every URL from these keys, never hardcode hosts, and send only what the real API expects.

## 3. Endpoint table

### 3.1 Instagram API with Instagram Login
| Method | Host + real path served | Real equivalent | Behaviour |
|---|---|---|---|
| GET | `www.instagram.com/oauth/authorize` | `www.instagram.com/oauth/authorize` | Validates `client_id`, `redirect_uri` (allowlist), `response_type=code`, `scope` (comma or space). Renders **fake consent page**: persona picker (12 seeded creators + "personal account" persona that errors), scope checkboxes, Approve / Deny, "scenario" dropdown. Approve → 302 `redirect_uri?code=…&state=…#_` (code 1h, single-use) [V]. Deny → `error=access_denied&error_reason=user_denied&error_description=The+user+denied+your+request` [V]. Supports `force_reauth`, `enable_fb_login` (ignored). |
| POST | `api.instagram.com/oauth/access_token` | `api.instagram.com/oauth/access_token` | form: client_id, client_secret, grant_type=authorization_code, redirect_uri, code → `{"data":[{"access_token","user_id","permissions":"instagram_business_basic,…"}]}` [V]. Reused/expired code → 400 OAuthException code 100 subcode 36007-like [I]. |
| GET | `graph.instagram.com/access_token` | `graph.instagram.com/access_token` | `grant_type=ig_exchange_token&client_secret&access_token` → `{"access_token","token_type":"bearer","expires_in":5183944}` [V]. |
| GET | `graph.instagram.com/refresh_access_token` | same | `grant_type=ig_refresh_token`; enforces token ≥24h old (virtual clock) & unexpired [V]; else 400/190. |
| GET | `graph.instagram.com/me` | `/me` | `fields=` projection: user_id, id, username, name, account_type (BUSINESS/MEDIA_CREATOR), followers_count, follows_count, media_count, profile_picture_url, biography. |
| GET | `graph.instagram.com/me/media`, `/{ig-user-id}/media` | same | Cursor paging (`limit` ≤100, `after`/`before`, `paging.cursors`, `paging.next` absolute URL on the requesting vhost origin). Fields: id, shortcode, permalink, media_type (IMAGE/VIDEO/CAROUSEL_ALBUM), media_product_type (FEED/REELS/STORY), timestamp, like_count, comments_count, caption, thumbnail_url, media_url, legacy_instagram_media_id. |
| GET | `graph.instagram.com/{media-id}` | same | Single media; removed → error 100 subcode 33 "Unsupported get request. Object … does not exist" [I]. |
| GET | `graph.instagram.com/{media-id}/insights` | same | `metric=` validated per type (FEED/REELS/STORY lists from doc 06); deprecated metrics (`impressions`, `plays`, `video_views`…) → error 100 "metric … no longer supported" [V doc06]. Response `{"data":[{"name","period":"lifetime","values":[{"value":n}],"title","description","id":"{media}/insights/{name}/lifetime"}]}`. Stories >24h → empty `data: []`. Insights lag: first `INSIGHTS_LAG_MIN` (default 0, scenario 48h) returns `[]`. |
| GET | `graph.instagram.com/{ig-user-id}/insights` | same | `metric_type=total_value`, `period=day`, `since/until`, `breakdown`; demographics `follower_demographics`/`engaged_audience_demographics` with `period=lifetime&timeframe=this_month|this_week|prev_month&breakdown=age|gender|country|city` → top-45 buckets; <100 followers → error 10/"Not enough viewers" [I]. |
| GET | `graph.instagram.com/me/permissions`-style debug | — | `/__admin/tokens/:token` instead (real IG has no debug_token on graph.instagram.com) [I]. |

### 3.2 Instagram API with Facebook Login (graph.facebook.com)
| Method | Host + real path served | Behaviour |
|---|---|---|
| GET | `graph.facebook.com/ig_hashtag_search?user_id&q` | Returns `{"data":[{"id":"1784…"}]}`; deterministic id = hash(tag). Records query in per-IG-user **rolling 7-day set**; 31st unique tag → error **code 24, subcode 2207024**-style "max 30 unique hashtags" [I exact code; V limit]. Repeats in window free. Emoji/`#` stripped; unknown tag still gets id. |
| GET | `graph.facebook.com/{hashtag-id}/top_media?user_id&fields&limit` | Sampled public media for tag (seeded "other creators" + our personas' posts using the tag); counts toward 30/7d window (Aug-2026 doc) [V doc06]. Fields id, caption, media_type, comments_count, like_count, permalink, timestamp, media_url (randomly omitted ~5% to mimic copyrighted-audio rule) [V doc06]. |
| GET | `graph.facebook.com/{hashtag-id}/recent_media` | Only media with timestamp within last 24h. |
| GET | `graph.facebook.com/{ig-user-id}/recently_searched_hashtags` | From window store. |
| GET | `graph.facebook.com/{ig-user-id}?fields=business_discovery.username(x){…}` | Parses nested field syntax incl. `media.limit(n){…}`; returns public stats incl. `view_count` for Reels; target not found / personal → error 110 subcode 2207013-style [I]. |
| GET | `graph.facebook.com/me/accounts`, `/{page-id}?fields=instagram_business_account` | Minimal "house" Page ↔ house IG account for setup flows. |
| GET | `graph.facebook.com/debug_token?input_token` | Token introspection (scopes, expires_at, is_valid). |
| GET | `graph.facebook.com/oauth/access_token` (+ `/dialog/oauth` under `graph.facebook.com/dialog`) | Optional FB Login for house account; can be skipped by seeding a long-lived house token. |

### 3.3 Meta webhooks (mock → our API)
| Trigger (admin UI / REST) | Request to `SOCIAL_WEBHOOK_TARGET` |
|---|---|
| Deauthorize persona | POST `{deauth_path}` form `signed_request=<b64url(sig)>.<b64url(payload)>`; payload `{"algorithm":"HMAC-SHA256","issued_at","expires"?,"user_id":"<app-scoped id>"}`; sig = HMAC-SHA256(app_secret, encodedPayload) [V]. Also revokes all tokens of that persona. |
| Data deletion | POST `{deletion_path}` same envelope; mock asserts response JSON `{url, confirmation_code}` and shows pass/fail [V]. |
| Bad-signature variant | Same but signed with wrong secret → expect our 400. |
| (optional) `comments`/`mentions` field webhooks + GET verification handshake (`hub.mode`, `hub.verify_token`, `hub.challenge`) | For future features. |

### 3.4 YouTube Data API v3 (host `www.googleapis.com`, path `/youtube/v3/*`)
| Method | Path | Behaviour |
|---|---|---|
| GET | `www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails,status&id=a,b…(≤50)&key=` | `youtube#videoListResponse`, `items[]` with `statistics.{viewCount,likeCount,favoriteCount:"0",commentCount}` **as strings**; `contentDetails.duration` ISO-8601; unknown/private/deleted ids silently omitted (real behaviour) [I-known]; >50 ids → 400. Costs 1 unit. |
| GET | `www.googleapis.com/youtube/v3/channels?part=…&id=|forHandle=@h|mine=true` | `subscriberCount` rounded to 3 sig figs, `hiddenSubscriberCount`, `contentDetails.relatedPlaylists.uploads` = `UU…`. `mine=true` requires Bearer token. |
| GET | `www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=UU…&maxResults≤50&pageToken` | Uploads newest-first, `nextPageToken`. |
| GET | `www.googleapis.com/youtube/v3/search` | Implemented but charges **100 units** to surface misuse. |
| — | auth | Either `key=` (must match `plugin-yt-key`; wrong → 400 `keyInvalid`) or `Authorization: Bearer`. |
| — | quota | Per-key daily counter (reset midnight America/Los_Angeles on virtual clock); over budget (`SOCIAL_YT_QUOTA=10000`) → **403** `{"error":{"code":403,"message":"The request cannot be completed because you have exceeded your quota.","errors":[{"message":…,"domain":"youtube.quota","reason":"quotaExceeded"}]}}` [V status/reason; I domain/envelope]. |

### 3.5 YouTube Analytics v2 (host `youtubeanalytics.googleapis.com`, path `/v2/*`)
| GET `youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate&endDate&metrics&dimensions&filters&sort&maxResults` | Bearer required + `yt-analytics.readonly` scope else 403 `insufficientPermissions`. Returns `{"kind":"youtubeAnalytics#resultTable","columnHeaders":[{name,columnType:"DIMENSION|METRIC",dataType}],"rows":[[…]]}`. Supports dimensions `day`, `video`, `ageGroup`+`gender` (`viewerPercentage`), `country`, `creatorContentType`; metrics views, likes, comments, shares, estimatedMinutesWatched, averageViewDuration, subscribersGained. Last `YTA_LAG_DAYS` (default 2) have no rows. |

### 3.6 Google OAuth2
| Method | Path | Behaviour |
|---|---|---|
| GET | `accounts.google.com/o/oauth2/v2/auth` | client_id, redirect_uri, scope, `access_type=offline`, `prompt=consent`, state, PKCE (`code_challenge[_method]`) → consent page (persona = YouTube channel, scope checkboxes; unticking analytics simulates granular consent). Deny → `error=access_denied`. |
| POST | `oauth2.googleapis.com/token` | `grant_type=authorization_code` → `{access_token, expires_in:3599, refresh_token (only first consent or prompt=consent), scope, token_type:"Bearer", id_token?}`; `grant_type=refresh_token` → new access token; revoked/expired refresh → 400 `{"error":"invalid_grant","error_description":"Token has been expired or revoked."}`. Scenario "testing-mode": refresh tokens die after 7 days virtual [I doc06]. |
| POST | `oauth2.googleapis.com/revoke` | Revokes; 200. |
| GET | `oauth2.googleapis.com/tokeninfo?access_token` | Scopes/expiry for debugging. |

### 3.7 Admin / inspector (vhost `social.plugin.localhost`, port 4600, `/__admin`; also embeddable as a tab in `plugin/console`)
| Path | Purpose |
|---|---|
| `GET /__admin` | Web UI: persona list, per-persona tabs (IG profile, media grid with growth sparkline, YT videos, tokens, hashtag window), scenario switchboard, request log (last 500, with headers/body, filter by persona/route), webhook firing buttons, clock controls. |
| `GET/PATCH /__admin/personas/:id` | Tweak followers, account_type, ER, avgViews, demographics, private/hidden subs. |
| `POST /__admin/personas/:id/media` | Create post/reel/story/video (returns shortcode/permalink & YT id) — used by e2e tests to "publish" a sponsored post. |
| `PATCH /__admin/media/:id` | Set state `live|removed|private|copyright_muted`, override curve params, force counts. |
| `POST /__admin/clock` | `{advance:"6h"}` / `{set:"2026-12-01T00:00Z"}` / `{scale:360}`. |
| `POST /__admin/scenarios` | Activate scenario(s) globally or per persona/token/route (see §5). |
| `POST /__admin/webhooks/meta/{deauthorize|delete}` | Fire signed webhook; returns our API's response. |
| `POST /__admin/reset` | Reset to seed (tests call this in `beforeEach`). |
| `GET /__admin/tokens`, `/__admin/requests` | Inspect issued tokens and the call log (assert polling cadence, quota usage). |

## 4. Wire-format fidelity (must match real)
- **Graph errors**: `{"error":{"message","type":"OAuthException","code","error_subcode"?,"fbtrace_id"}}`, HTTP 400 (190, 100) / 403 or 400 for throttles [I status]. Messages copied from real: 190 "Error validating access token: Session has expired on …" (subcode 463), revoked (subcode 460/458), throttles "(#4) Application request limit reached", "(#17) User request limit reached", "(#32) Page request limit reached", "(#613) Calls to this api have exceeded the rate limit.", 80002 "There have been too many calls to this Instagram account" [V codes; I wording].
- **Usage headers** on every graph response: `X-App-Usage: {"call_count":n,"total_time":n,"total_cputime":n}` (percent, rolling 1h) and `X-Business-Use-Case-Usage: {"<ig-user-id>":[{"type":"instagram","call_count","total_cputime","total_time","estimated_time_to_regain_access"}]}` [V]. Computed from a real sliding-window counter per app / per IG account against configurable budgets (`SOCIAL_BUC_CALLS_PER_HOUR`, `SOCIAL_APP_CALLS_PER_HOUR`) so the backend's ">80% slow down" logic gets exercised naturally.
- Numbers: Graph counts are JSON numbers, ids are **strings**; YouTube statistics are **strings**; timestamps Graph `2026-11-24T10:00:00+0000`, YouTube RFC3339 `Z`.
- `fields=` projection: return only requested fields (+ `id`), unknown field → error 100 "(#100) Tried accessing nonexisting field (x)" when `SOCIAL_STRICT`.
- Paging `next` URLs use the requesting vhost origin (real host in transparent mode, `localhost:460x` in overlay).

## 5. Deterministic failure scenarios
Scenario engine = ordered rules `{match:{route?,persona?,token?,nth?,probability?(seeded)}, effect, ttl?|count?}`; presets toggled in the admin UI or `POST /__admin/scenarios` (scoped by persona / token / route). No magic request header: our adapters send only real-API headers, so scenario selection is always out-of-band (admin API from tests, or bound to a persona chosen on the consent page).

| Preset | Effect |
|---|---|
| `ig.token_expired` | All calls for token → 190/463; refresh → 190 (must reconnect) |
| `ig.token_revoked` | 190/460 (also triggered by deauthorize webhook) |
| `ig.refresh_too_early` | Refresh <24h → 400 OAuthException |
| `ig.app_rate_limit` | code 4 + X-App-Usage ≥100 |
| `ig.user_rate_limit` | code 17 |
| `ig.buc_throttle` | 80002 + BUC header `estimated_time_to_regain_access: N` (honours virtual clock; clears after N min) |
| `fb.page_limit` / `fb.custom_limit` | 32 / 613 |
| `ig.media_removed` | media → error 100/33; disappears from /me/media |
| `ig.media_private` / `ig.account_personal` | account_type PERSONAL → insights error 10 "(#10) … not supported for personal accounts"-style [I] |
| `ig.insights_lag` | insights `data: []` for first 48 h |
| `ig.collab_not_owner` | post visible only on another persona's feed (tests fallback) |
| `fb.hashtag_cap` | pre-fill window with 30 tags |
| `yt.quota_exceeded` | 403 quotaExceeded until next PT midnight |
| `yt.video_private` / `yt.video_deleted` | id omitted from `items` |
| `yt.hidden_subscribers` | `hiddenSubscriberCount:true`, no subscriberCount |
| `google.invalid_grant` | refresh → 400 invalid_grant |
| `google.scope_denied` | analytics scope missing → YTA 403 |
| `net.slow` / `net.5xx` / `net.reset` | latency (ms), 500/503 with `{"error":{"code":2,"is_transient":true}}`, socket destroy — for retry/backoff tests |

## 6. Data model (state)
```ts
App        { appId, appSecret, kind:'ig'|'fb'|'google', redirectUris[], ytApiKey? }
Persona    { id:'c_01', name, igUserId:'1784…', igUsername:'aaravshoots', appScopedId, accountType:'MEDIA_CREATOR'|'BUSINESS'|'PERSONAL',
             followers, follows, category, tier, er, avgViews, city, state, languages,
             demographics:{ age:{'18-24':.42,…}, gender:{F:.38,M:.6,U:.02}, country:{IN:.86,AE:.03,US:.03,…}, city:{'Mumbai, Maharashtra':.18,…} },
             yt:{ channelId:'UC…', handle:'@aaravshoots', subscribers, hiddenSubs:false, uploadsPlaylistId:'UU…' },
             growth:{ followerDailyPct, seed } }
Media      { id:'179…'(17-18 digit str), shortcode, legacyPk, ownerPersonaId, collaborators[], mediaType, productType,
             caption, hashtags[], publishedAt, state:'live'|'removed'|'private'|'copyright_muted',
             curve:{ peakViews, k, t50Hours, tailDailyPct, likeRate, commentRate, saveRate, shareRate, reachRatio, noise }, overrides? }
YtVideo    { id(11 chars), channelId, title, publishedAt, durationSec, isShort, privacy, curve, overrides? }
AuthCode   { code, appId, personaId, scopes[], redirectUri, pkce?, expiresAt, used }
Token      { token, kind:'ig_short'|'ig_long'|'google_access'|'google_refresh'|'fb_house', personaId, scopes[], issuedAt, expiresAt, revoked }
HashtagWindow { igUserId, tag, hashtagId, firstQueriedAt }        // rolling 7 d
UsageWindow   { key:'app:{id}'|'buc:{igUserId}'|'yt:{key}', events[] } // sliding counters / daily quota
Scenario   { id, match, effect, remaining?, until? }
RequestLog { ts, method, route, persona?, status, latencyMs, reqHeaders, resBody(truncated) }
WebhookLog { ts, kind, payload, signature, targetStatus, targetBody }
```
- Seed loader reads `velvet_pitch_app/assets/mock/creators.json` (12 personas: c_01 aaravshoots fashion micro 48.2k … c_11 vikramrides automotive macro 305k, c_12 priyareads education micro 92k) and `hashtags.json` (tag pool), copied into the image at build (`COPY` or bind mount `./velvet_pitch_app/assets/mock:/seed:ro`) so the Flutter mock UI and the backend mock agree on handles/numbers.
- Demographics generated per category/city (e.g. beauty → 70 % F; gaming → 80 % M, 18-24 heavy; city mix weighted to persona's state + metros) via seeded PRNG.
- Per persona: 30–60 historical IG media over 180 days + 20–40 YT uploads (≈30 % Shorts), so `avgViews` of last 12 ≈ creators.json `avgViews` and ER ≈ `engagement`.
- Extra 200 seeded "public" accounts for hashtag/top_media and Business Discovery targets.
- IDs: IG user `1784xxxxxxxxxxx` (17 digits), media 17–18 digits, YT channel `UC` + 22 chars, video 11 chars `[A-Za-z0-9_-]` — all deterministic from `SOCIAL_SEED`.

## 7. Realistic growth (per poll)
- Metric at age *t* hours (virtual clock): `views(t) = peak · (1 − e^{−k·t})` blended with logistic early ramp `1/(1+e^{−(t−t50)/s})`, plus long tail `+ peak·tailDailyPct·max(0,t−72)/24`. Reels: fast (t50≈10 h, 85 % of lifetime by 72 h); Feed: t50≈6 h, flat after 48 h; Stories: linear to 24 h then frozen & insights vanish; YT long-form: t50≈48 h, tail 1–2 %/day for weeks; Shorts: bursty, optional second "viral" bump (seeded 5 % chance).
- `peak` ~ LogNormal(μ = ln(persona.avgViews), σ = 0.6); sponsored posts −15 % [I]. reach = views·U(0.55,0.8); likes = views·likeRate (derived from persona ER), comments = likes·U(0.01,0.04), saves/shares by category (finance/education high saves; memes high shares).
- **Monotonic**: values computed from *t* only + deterministic per-media noise keyed by `floor(t/pollGranularity)`, then `max(prev, new)` stored — so repeated polls never decrease (except scenario `ig.metric_correction` dips 1–2 % like real recounts).
- Insights lag: public `like_count` updates immediately; insights `views` trail by `INSIGHTS_LAG_MIN`; YTA rows lag 2 days; Data API viewCount "freezes" briefly (seeded) to mimic YouTube's verification stalls.
- Followers grow `followerDailyPct` (0.05–0.4 %) + small jump after viral posts → `follows_and_unfollows` insight consistent.
- Virtual clock lets e2e test "30-day campaign" in seconds: `POST /__admin/clock {advance:"30d"}`.

## 8. Shortcode ↔ media-id mapping (post URL submission)
- Every Media gets `legacyPk` (64-bit int) and `shortcode = base64url-IG-alphabet(legacyPk)` (alphabet `A-Za-z0-9-_`, the real IG encoding [I widely documented]); `permalink = https://www.instagram.com/{p|reel}/{shortcode}/` (real host string, so URL parser tests match prod) and `legacy_instagram_media_id` field exposed [V field exists].
- Graph `id` is a **separate** 17–18-digit id (as in reality there's no documented shortcode lookup [V]) → backend must page `/me/media?fields=id,shortcode,permalink` and match; mock supports that and the collab-not-owner edge case.
- Admin "Copy URL" buttons give `instagram.com/reel/…`, `youtu.be/…`, `youtube.com/shorts/…` for pasting into the Flutter app.
- Optional `HEAD /shorts/:id` on vhost `www.youtube.com` (add to gateway if this heuristic is used; overlay port 4609) → 200 for Shorts / 303 for long-form, to test the Shorts heuristic [I].

## 9. Hashtag 30/7-day cap logic
- Window key = IG user id of the *house* account. On `ig_hashtag_search` and on `top_media`/`recent_media` (per Aug-2026 rule), add tag if not present with `firstQueriedAt=now`. Evict entries older than 7×24 h (virtual clock). If size would exceed 30 → error. `recently_searched_hashtags` returns the set. Admin can clear/prefill.

## 10. Compose & test usage
```yaml
# plugin/compose.plugin.yml (excerpt)
social:
  build: ./social                      # @velvet-plugin/social
  ports: ["4600-4608:4600-4608"]       # overlay mode: browser reaches 4601 (IG consent) / 4605 (Google consent)
  networks:
    default:
      aliases: [graph.instagram.social.plugin]   # optional, for Host-based routing without the gateway
  environment: { SOCIAL_SEED: velvet, SOCIAL_WEBHOOK_TARGET: http://api:3000/v1/webhooks/meta, SOCIAL_APP_SECRET: plugin-ig-secret, SOCIAL_SEED_DIR: /seed }
  volumes: ["../velvet_pitch_app/assets/mock:/seed:ro"]
  healthcheck: { test: ["CMD","wget","-qO-","http://localhost:4600/healthz"] }
# transparent mode: plugin/gateway Caddy maps www.instagram.com, api.instagram.com, graph.instagram.com,
# graph.facebook.com, accounts.google.com, oauth2.googleapis.com, www.googleapis.com,
# youtubeanalytics.googleapis.com -> reverse_proxy social:4600 { header_up X-Forwarded-Host {host} }
# (www.googleapis.com is shared: gateway routes /youtube/* and /oauth2/v3/* to social, /upload|/storage/* etc. to other emulators)
```
- Overlay: `docker compose -f docker-compose.yml -f plugin/compose.plugin.yml --env-file plugin/env/local.env up`; transparent: use `plugin/env/transparent.env` (only creds; URLs default). Backend code identical in both.
- e2e (CI may use plugin): `beforeEach → POST social.plugin.localhost:4600/__admin/reset`, set scenarios/clock via admin API, drive the real backend endpoints, assert DB snapshots & backoff. Tests never make the backend send emulator-specific headers.
- Contract safety: keep a small **record/replay suite** (staging, real Meta/Google with test accounts + OAuth Playground tokens) whose captured JSON is diffed against mock responses in CI monthly to catch drift (Graph version bumps, metric deprecations).
- Effort estimate [I]: OAuth+tokens 1.5 d; IG graph+insights 2 d; FB hashtag/BD 1.5 d; YouTube+YTA 1.5 d; growth engine 1 d; scenarios+usage headers 1 d; admin UI 2 d; webhooks 0.5 d → **~11 dev-days**.

## 11. Risks / notes
- Drift from real APIs (Meta changes monthly) → pin Graph version in adapters, record/replay check above.
- Emulator can never reach prod: it ships only in `plugin/` (not in prod images/infra); transparent mode needs the local CA trusted, which prod containers never have. No production guard code in `backend/` (CONTRACT §11 forbids mock branches).
- Don't use real creators' handles beyond our fictional seed; avatars from pravatar/picsum as in UI mocks.
- Exact error subcodes/messages marked [I] should be confirmed from real responses during the first staging smoke test and updated in the mock's fixtures.

## Sources
- posthole: https://github.com/socialpyre/posthole , https://pypi.org/project/posthole/
- navikt mock-oauth2-server: https://github.com/navikt/mock-oauth2-server (via https://awesome.ecosyste.ms/projects/github.com%2Fnavikt%2Fmock-oauth2-server)
- WireMock templates: https://library.wiremock.org , https://library.wiremock.org/catalog/api/i/instagram.com/instagram-com , https://library.wiremock.org/catalog/api/g/googleapis.com/googleapis-com-youtube , https://library.wiremock.org/catalog/api/g/googleapis.com/googleapis-com-youtubeanalytics , https://wiremock.org/docs/mock-api-templates
- Mockoon samples: https://mockoon.com/mock-samples/instagramcom , https://mockoon.com/mock-samples/googleapiscom-youtube , https://mockoon.com/mock-samples/googleapiscom-youtubeanalytics , https://mockoon.com/templates/
- Microcks: https://github.com/microcks/microcks
- YouTube-operational-API: https://github.com/Benjamin-Loison/YouTube-operational-API
- Meta test users / roles / Explorer: https://developers.facebook.com/docs/development/build-and-test/test-users , https://developers.facebook.com/docs/development/build-and-test/app-roles , https://developers.facebook.com/docs/graph-api/guides/explorer
- IG Business Login (authorize/deny/token shapes): https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
- Data deletion callback (signed_request): https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
- Rate limiting headers & codes: https://developers.facebook.com/docs/graph-api/overview/rate-limiting
- YouTube errors (quotaExceeded 403): https://developers.google.com/youtube/v3/docs/errors
- OAuth Playground with own creds: https://developers.google.com/youtube/analytics/authentication , https://developers.google.com/google-ads/api/docs/oauth/playground
- Real-API facts reused from `06-social-apis.md` (its source list).
