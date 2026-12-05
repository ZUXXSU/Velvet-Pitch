# @velvet-plugin/social

Local, stateful emulator for every social / identity provider the Velvet Pitch backend talks to:

- **Instagram API with Instagram Login** — consent page, code exchange, long-lived tokens + refresh, `/me`, media, insights
- **Instagram API with Facebook Login** (`graph.facebook.com`) — hashtag search (30 unique / rolling 7 days), `top_media` / `recent_media`, Business Discovery, `debug_token`, `/me/accounts`
- **Meta app webhooks** — deauthorize + data-deletion `signed_request` (HMAC-SHA256) fired at the backend
- **Google OAuth 2.0 / OIDC** — consent page, `token` / `revoke` / `tokeninfo`, discovery document, JWKS, ID tokens for Google Sign-In, service-account JWT bearer grant (used by FCM HTTP v1)
- **YouTube Data API v3** — `videos`, `channels`, `playlistItems`, `search`, `commentThreads` with daily quota accounting (reset at Pacific midnight on the virtual clock)
- **YouTube Analytics API v2** — `reports` with `day` / `month` / `video` / `country` / `creatorContentType` / `ageGroup,gender` dimensions

Everything answers on the **real API paths**; the platform is selected by the **Host header**, never by a path prefix, so the backend builds URLs exactly as in production (CONTRACT §10/§11). Nothing in `backend/`, the Flutter app or the web apps knows this package exists.

Implementation reference: `docs/research/14-social-mocks.md` (design) and `docs/research/06-social-apis.md` (real API behaviour).

## Run

```bash
docker compose -f docker-compose.yml -f plugin/compose.plugin.yml --env-file plugin/env/local.env up social
# or without Docker (Node 24 runs the TypeScript sources directly)
cd plugin/social && npm install && npm start
```

Admin UI: <http://localhost:4600/__admin> · health: `GET http://localhost:4600/healthz`

## Ports and virtual hosts

| Real host | Overlay port | What is served |
|---|---|---|
| `social.plugin.localhost` (admin) | 4600 | `/__admin` UI + JSON API, `/healthz` |
| `www.instagram.com` | 4601 | `/oauth/authorize` consent page, `/p/{shortcode}/`, `/reel/{shortcode}/`, `/{username}/` |
| `api.instagram.com` | 4602 | `POST /oauth/access_token` |
| `graph.instagram.com` | 4603 | `/access_token`, `/refresh_access_token`, `[/vNN.N]/me`, `/{id}`, `/{id}/media|stories|insights|comments|children` |
| `graph.facebook.com` | 4604 | `[/vNN.N]/ig_hashtag_search`, `/{hashtag-id}/top_media|recent_media`, `/{ig-user-id}?fields=business_discovery.username(x){…}`, `/{ig-user-id}/recently_searched_hashtags`, `/debug_token`, `/me`, `/me/accounts`, `/{page-id}`, `/oauth/access_token` |
| `accounts.google.com` | 4605 | `/o/oauth2/v2/auth` consent page, `/.well-known/openid-configuration` |
| `oauth2.googleapis.com` | 4606 | `POST /token`, `POST|GET /revoke`, `GET|POST /tokeninfo` |
| `www.googleapis.com` | 4607 | `/youtube/v3/*`, `/oauth2/v3/certs`, `/oauth2/v3/userinfo`, `/oauth2/v2/userinfo`, `/oauth2/v3/tokeninfo` |
| `youtubeanalytics.googleapis.com` | 4608 | `/v2/reports` |

Virtual host resolution order (per request):

1. `X-Forwarded-Host` (set by `plugin/gateway` Caddy in transparent mode)
2. `Host` when it equals a known real host, or `<real-host>.social.plugin` (compose network alias)
3. The local listening port (overlay mode: `localhost:4603` → `graph.instagram.com`)
4. Otherwise **421 Misdirected Request** with the list of known hosts

The Graph version segment (`/v23.0/…`) is optional and ignored. Absolute URLs the emulator emits (paging `next`, discovery document endpoints) use the **requesting origin** (real host in transparent mode, `localhost:460x` in overlay mode). `permalink` always uses `https://www.instagram.com/...` so URL parsers behave as in production.

## Main-project configuration values (overlay mode)

These are ordinary production keys; the plugin only supplies values (put them in `plugin/env/local.env`):

| Key | Overlay value |
|---|---|
| `INSTAGRAM_OAUTH_BASE` | `http://localhost:4601` (browser-facing) |
| `INSTAGRAM_API_BASE` | `http://social:4602` |
| `INSTAGRAM_GRAPH_BASE` | `http://social:4603` |
| `FACEBOOK_GRAPH_BASE` | `http://social:4604` |
| `GOOGLE_OAUTH_BASE` | `http://localhost:4605` (browser-facing) |
| `GOOGLE_TOKEN_URL` | `http://social:4606/token` |
| `GOOGLE_REVOKE_URL` | `http://social:4606/revoke` |
| `YOUTUBE_API_BASE` | `http://social:4607/youtube/v3` |
| `YOUTUBE_ANALYTICS_BASE` | `http://social:4608/v2` |
| `GOOGLE_OIDC_ISSUER` | `https://accounts.google.com` (unchanged — CONTRACT §13) |
| `GOOGLE_JWKS_URL` | `http://social:4607/oauth2/v3/certs` |
| `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` | `plugin-ig-app` / `plugin-ig-secret` |
| `META_APP_ID` / `META_APP_SECRET` | `plugin-ig-app` / `plugin-ig-secret` |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | `plugin-google-client` / `plugin-google-secret` |
| `GOOGLE_CLIENT_IDS` (Sign-In audiences) | `plugin-google-client` (plus any id listed in `SOCIAL_GOOGLE_AUDIENCES`) |
| `YOUTUBE_API_KEY` | `plugin-yt-key` |

In transparent mode all base URLs stay at production defaults; only credentials change.

### Google Sign-In issuer and keys (CONTRACT §13)

ID tokens are issued with `iss = https://accounts.google.com` (the real issuer, so `GOOGLE_OIDC_ISSUER` keeps its default everywhere). `GET /oauth2/v3/certs` serves a **combined JWKS**: the emulator's own RSA signing keys first, followed by Google's real keys fetched from `SOCIAL_GOOGLE_UPSTREAM_JWKS` (cached for one hour; if the fetch fails only local keys are returned). The backend therefore verifies both emulator-minted tokens and real Google tokens with the same configuration. ID tokens use real wall-clock `iat`/`exp` so standard verifiers accept them even when the virtual clock is advanced.

For native Google Sign-In (where the SDK talks to Google directly) mint a token for a persona with `POST /__admin/google/id-token {"personaId":"c_01","aud":"<client id>"}`.

## Plugin environment (`SOCIAL_*`, read only by this package)

| Variable | Default | Meaning |
|---|---|---|
| `SOCIAL_SEED` | `velvet` | PRNG seed; ids, curves and accounts are deterministic for a seed |
| `SOCIAL_SEED_DIR` | `/seed` (falls back to `./seed`) | Directory with `creators.json` + `hashtags.json` (mount `velvet_pitch_app/assets/mock`) |
| `SOCIAL_SEED_EPOCH` | start of current UTC day | Anchor for historical post timestamps (pin it for stable shortcodes across days) |
| `SOCIAL_PUBLIC_ACCOUNTS` | `200` | Generated public accounts (hashtag + Business Discovery targets) |
| `SOCIAL_CLOCK` | `virtual` | `real` forces scale 1; `virtual` allows fast-forward and scale |
| `SOCIAL_CLOCK_START` | now | Initial virtual time (ISO-8601) |
| `SOCIAL_TIME_SCALE` | `1` | Virtual seconds per real second |
| `SOCIAL_STATE` | `snapshot` | `memory` or `snapshot` (JSON snapshot written every few seconds and on shutdown) |
| `SOCIAL_STATE_FILE` | `/data/social-state.json` | Snapshot path |
| `SOCIAL_SNAPSHOT_INTERVAL_MS` | `5000` | Housekeeping / snapshot interval |
| `SOCIAL_STRICT` | `true` | Unknown `fields` → error #100, redirect URI allowlist, YouTube key check, ID-token audience check |
| `SOCIAL_IG_CLIENTS` | `plugin-ig-app:plugin-ig-secret` | Instagram apps (`id:secret`, comma separated) |
| `SOCIAL_FB_CLIENTS` | `plugin-fb-app:plugin-fb-secret` | Facebook apps (IG apps are accepted too) |
| `SOCIAL_GOOGLE_CLIENTS` | `plugin-google-client:plugin-google-secret` | Google OAuth clients |
| `SOCIAL_GOOGLE_AUDIENCES` | empty | Extra Sign-In audiences (Android / iOS / web client ids) |
| `SOCIAL_REDIRECT_URIS` | localhost backend, Flutter web, `velvetpitch://*`, OAuth Playground | Allowed redirect URIs; trailing `*` = prefix match |
| `SOCIAL_YT_KEYS` | `plugin-yt-key` | Accepted YouTube API keys |
| `SOCIAL_YT_QUOTA` | `10000` | Units per Pacific day per key / OAuth client |
| `SOCIAL_APP_CALLS_PER_HOUR` | `5000` | Budget behind `X-App-Usage` (≥100% → error #4) |
| `SOCIAL_BUC_CALLS_PER_HOUR` | `4800` | Budget behind `X-Business-Use-Case-Usage` per IG account (≥100% → 80002) |
| `SOCIAL_INSIGHTS_LAG_MIN` | `0` | Media insights trail public counts by N minutes |
| `SOCIAL_YTA_LAG_DAYS` | `2` | YouTube Analytics has no rows for the last N days |
| `SOCIAL_APP_SECRET` | first IG client secret | Secret used to sign Meta `signed_request` |
| `SOCIAL_BACKEND_WEBHOOK_BASE` | `http://host.docker.internal:8080/v1/webhooks` | Backend webhook base URL |
| `SOCIAL_WEBHOOK_DEAUTH_PATH` | `/meta/deauthorize` | Appended to the base |
| `SOCIAL_WEBHOOK_DELETION_PATH` | `/meta/data-deletion` | Appended to the base |
| `SOCIAL_CONSOLE_URL` | empty | If set (the console accepts it at its root or at `/ingest`), every event (requests, tokens, webhooks, clock, scenarios) is POSTed there as JSON |
| `SOCIAL_GOOGLE_ISSUER` | `https://accounts.google.com` | `iss` claim of minted ID tokens |
| `SOCIAL_GOOGLE_UPSTREAM_JWKS` | `https://www.googleapis.com/oauth2/v3/certs` | Real Google keys merged into the JWKS; empty disables |
| `SOCIAL_FB_HOUSE_TOKEN` | `EAAVelvetPluginHouseLongLivedToken` | Never-expiring FB-Login token of the house account (`house_01`) |
| `SOCIAL_PORT_BASE` | `4600` | Admin port; vhosts use +1 … +8 |
| `SOCIAL_BIND` | `0.0.0.0` | Bind address |
| `SOCIAL_REQUEST_LOG_SIZE` | `500` | Request log ring buffer |
| `SOCIAL_LOG_LEVEL` | `info` | Fastify log level |

Console events: single events are sent as `{"source":"social","type":"request|oauth.token|webhook|clock|scenario.activated|…","at":"<real ISO>","virtualAt":"<virtual ISO>","data":{…}}`; bursts are sent as `{"source":"social","type":"batch","events":[…]}`. Delivery failures back off silently.

## Data model and seed

- 12 creator personas from `creators.json` (`c_01` … `c_12`; IG username = `socials.instagram`, YouTube channel when `socials.youtube` is set), plus `c_personal` (a PERSONAL account that cannot connect) and `house_01` (FB-Login business account with a Page, used for hashtag search / Business Discovery).
- 30–60 historical IG media per creator over 180 days (reels, feed images, carousels), 2–4 live stories, 20–40 YouTube uploads (≈30 % Shorts). Portfolio entries become sponsored posts; their mock links (`instagram.com/p/xyz01`, `youtube.com/watch?v=xyz03`) resolve as aliases.
- ~200 generated public accounts (including the competitor handles from `hashtags.json`), 12–24 posts each, some with YouTube channels; they keep posting on the virtual clock so `recent_media` stays populated.
- Demographics per persona from category / city (top-45 buckets for `follower_demographics`).
- Ids: IG user `1784…` (17 digits), media 18 digits, `legacy_instagram_media_id` built like Instagram's pk (`ms << 23 | shard`) and `shortcode` = its base64url encoding; YouTube channel `UC…` (24), uploads playlist `UU…`, video ids 11 chars.

Growth: views follow a logistic ramp blended with saturation plus a decaying long tail (reels t50≈10 h, feed ≈6 h, stories linear to 24 h then frozen, long-form ≈48 h, Shorts with optional viral bump). Likes / comments / saves / shares derive from the persona's engagement rate and category. Public counts are monotonic per poll (high-water mark) unless the `ig.metric_correction` scenario dips them.

## Admin API (port 4600)

| Method + path | Purpose |
|---|---|
| `GET /__admin` | Velvet-styled inspector UI |
| `GET /__admin/overview` | Counts, clock, hosts with origins, config, scenario presets |
| `GET /__admin/personas?kind=creator|public|house&q=` | List personas |
| `GET /__admin/personas/:id` · `PATCH` | Detail (tokens, hashtag window, scenarios) · edit `followers`, `followerDailyPct`, `accountType`, `er`, `avgViews`, `hiddenSubs`, `subscribers`, `demographics`, `ageGated` |
| `GET /__admin/personas/:id/media?all=true` · `/videos` | Media / uploads with current metrics |
| `POST /__admin/personas/:id/media` | Publish `{type: post|carousel|reel|story|video|short, caption|title, hashtags[], publishedAt: "now"|"-2h"|ISO, peakViews, brand, sponsored, collaborators[]}` → shortcode, permalink, YouTube URLs |
| `GET|PATCH /__admin/media/:id` · `GET /__admin/media/:id/series` | Inspect / set `state` (`live|removed|private|copyright_muted`), `overrides` (force counts, `null` removes), `curve`, `resetHighWater` · growth series |
| `GET|PATCH /__admin/videos/:id` · `/series` | Same for YouTube (`privacy: public|unlisted|private|deleted`) |
| `GET /__admin/lookup?url=` | Resolve an Instagram / YouTube URL to the emulated object |
| `GET|POST /__admin/clock` | `{advance:"6h"}` · `{set:"2026-12-01T00:00:00Z"}` · `{scale:360}` · `{reset:true}` |
| `GET|POST /__admin/scenarios` · `DELETE /__admin/scenarios[/:id]` | Activate `{preset, scope:{personaId,token,mediaId,videoId,route,vhost}, params, ttl, count, probability}` (or `{scenarios:[…]}`) |
| `POST /__admin/webhooks/meta/deauthorize|delete` | `{personaId, variant: valid|bad_signature|expired|malformed, url?}` → delivery result + verdict |
| `GET /__admin/webhooks` | Webhook history |
| `GET /__admin/tokens` · `GET /__admin/tokens/:token` | Issued tokens |
| `POST /__admin/tokens/issue` | `{personaId, kind: ig_short|ig_long|fb_user|google_access|google_refresh, scopes?, ttlSec?, issuedAgo?}` |
| `POST /__admin/tokens/:token/revoke|expire|age` | Revoke, expire now, or shift issue time back (`{by:"25h"}`) for refresh tests |
| `GET|DELETE /__admin/requests` | Request log (`vhost`, `personaId`, `status=error`, `q`, `sinceId`) |
| `GET|DELETE /__admin/hashtags/:persona` · `POST …/prefill` | Inspect / clear / fill the 7-day hashtag window |
| `POST /__admin/google/id-token` | Mint a Google ID token for a persona |
| `GET|DELETE /__admin/quota` | YouTube quota usage per key / client |
| `POST /__admin/reset` | Reset to seed (tests call this in `beforeEach`) |
| `POST /__admin/snapshot` | Write the JSON snapshot now |

## Failure scenarios

| Preset | Effect |
|---|---|
| `ig.token_expired` | 190 / 463 on every call; refresh also fails |
| `ig.token_revoked` | 190 / 460 |
| `ig.refresh_too_early` | `refresh_access_token` → 400 OAuthException |
| `ig.app_rate_limit` | #4 with `X-App-Usage` at 100 % |
| `ig.user_rate_limit` | #17 |
| `ig.buc_throttle` | 80002 + `estimated_time_to_regain_access` (clears after `params.minutes` virtual minutes) |
| `fb.page_limit` / `fb.custom_limit` | #32 / #613 |
| `fb.hashtag_cap` | Fills the house window with 30 tags → next new tag fails (#24 / 2207024) |
| `ig.media_removed` | 100 / 33 and gone from `/me/media` |
| `ig.media_private` | Hidden from public pages, hashtag search and Business Discovery |
| `ig.account_personal` | `account_type: PERSONAL`, insights → #10 |
| `ig.insights_lag` | Media insights `data: []` until older than `params.hours` |
| `ig.collab_not_owner` | Media shows on `params.ownerPersonaId`'s feed only |
| `ig.metric_correction` | Next reads dip by `params.pct` % |
| `yt.quota_exceeded` | 403 `quotaExceeded` until the next Pacific midnight |
| `yt.video_private` / `yt.video_deleted` | Omitted from `items` |
| `yt.hidden_subscribers` | `hiddenSubscriberCount: true`, no `subscriberCount` |
| `yt.views_frozen` | `viewCount` stuck at activation value |
| `google.invalid_grant` | Refresh → 400 `invalid_grant` |
| `google.scope_denied` | YouTube Analytics → 403 `insufficientPermissions` |
| `google.testing_mode` | Refresh tokens die after 7 virtual days (`refresh_token_expires_in` reported) |
| `net.slow` / `net.5xx` / `net.reset` | Latency, 5xx with transient envelope, socket reset |

Scenarios can also be attached to a persona straight from the consent pages ("Attach failure scenario"). Selection is always out-of-band: adapters never send emulator-specific headers.

## Wire-format notes

- Graph errors: `{"error":{"message","type","code","error_subcode"?,"fbtrace_id"}}`; ids are strings, counts numbers, timestamps `2026-11-24T10:00:00+0000`.
- `X-App-Usage` and `X-Business-Use-Case-Usage` are computed from sliding one-hour windows on the virtual clock.
- `api.instagram.com/oauth/access_token` answers `{"data":[{"access_token","user_id","permissions"}]}`; its errors use the legacy `{"error_type","code","error_message"}` shape.
- Deprecated media metrics (`impressions`, `plays`, `video_views`, …) → #100; unsupported metric for a product type → #100; stories older than 24 h → `data: []`.
- `follower_demographics` / `engaged_audience_demographics` require `period=lifetime`, `timeframe=this_week|this_month|prev_month`, `breakdown=age|gender|country|city` and ≥100 followers; results are the top 45 buckets.
- YouTube statistics are strings; `subscriberCount` is rounded to three significant figures; unknown / private / deleted ids are silently omitted; `search.list` costs 100 units.
- Meta `signed_request` = `base64url(HMAC-SHA256(secret, payload)) + "." + base64url(payload)` with payload `{"algorithm":"HMAC-SHA256","issued_at","user_id"}` (`user_id` = Instagram user id, same as `/me.user_id`); a valid deauthorize also revokes the persona's Instagram tokens.

## Files

- `Dockerfile` — `node:24-alpine`, non-root, `EXPOSE 4600-4608`, healthcheck on `:4600/healthz`
- `compose.fragment.yml` — `social` service block (ports, env, seed mount, network aliases, volume) for `plugin/compose.plugin.yml`
- `seed/` — fallback copies of `creators.json` / `hashtags.json` (the compose fragment mounts the live files at `/seed`)
- `src/` — server (`index.ts`), vhost routing, state store, engines (growth, insights, scenarios, usage, hashtags, quota, webhooks), routes per host, Velvet consent pages
- `public/` — admin UI (static HTML / CSS / JS)
