> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 06 — Social Platform APIs for Velvet Pitch (researched 2026-11-24)

Legend: [V] = verified against official doc this session; [I] = inference / unverified / third-party.

## 0. TL;DR recommendation
- **Instagram = core.** Use Meta's official Instagram Platform. Primary creator connect = **Business Login for Instagram** (host `graph.instagram.com`, no FB Page needed, works for Creator + Business accounts). Personal IG accounts cannot be connected (Basic Display API died 2024-12-04) [V].
- **Hashtag intelligence + competitor (Business Discovery) need the Facebook-Login flavour** (`graph.facebook.com`, IG account linked to a FB Page, "Instagram Public Content Access" feature). Plan: Velvet Pitch owns 1+ "house" IG Business accounts linked to a Page and runs these queries with that token; optionally offer creators Facebook Login too [V for hashtag; Business Discovery listed only for FB/Unified Login — IG-Login support unconfirmed].
- **YouTube = core.** Data API v3 with an **API key** for public video/channel stats (no OAuth needed) + OAuth (`youtube.readonly`, `yt-analytics.readonly`) for audience demographics / shares / Shorts split [V].
- Polling, not webhooks, for metrics: insights webhooks are NOT supported with Instagram Login [V]; YouTube has no stats webhooks.
- Third-party data (Modash/HypeAuditor/Phyllo-InsightIQ/Influencers.club) only for **discovery/vetting of non-connected creators** and fake-follower scores; avoid scraping for core tracking (ToS + DPDP risk).
- TikTok: banned in India since 2020 → skip. X: pay-per-use, skip for MVP. LinkedIn: skip. Snapchat: Public Profile API exists but partner-gated → later. Moj/Josh/ShareChat: no public developer API found → skip.

## 1. Instagram

### 1.1 API flavours [V]
| | Instagram API with Instagram Login | Instagram API with Facebook Login (and Unified Login) |
|---|---|---|
| Host | graph.instagram.com | graph.facebook.com |
| FB Page needed | No | Yes (IG pro account linked to Page) |
| Token | Instagram User token | Facebook User token / System User |
| Perms for insights | `instagram_business_basic`, `instagram_business_manage_insights` | `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list` (+`ads_read`/`ads_management` if BM role) |
| Hashtag search | **Not supported** | Yes (needs Instagram Public Content Access feature) |
| Business Discovery | Not documented for IG Login | Yes |
| Insights webhooks (story_insights) | **Not supported** | Yes |
| `total_*` metrics (organic+paid), `saved_count`/`shares_count`/`media_product_type` fields | No | Yes |
- Insights became available to Instagram-Login apps on 2025-01-21 [V changelog].
- Basic Display API deprecated 2024-12-04, all requests error [V]. Personal accounts unsupported; creators must switch to Creator/Business (free, in-app).
- Meta docs now recommend Unified Login for new integrations [V overview].

### 1.2 Tokens [V]
- Auth code 1h → short-lived token 1h → long-lived token **60 days**, refreshable (`GET graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token` — token must be ≥24h old and unexpired [I: from prior docs]). Refresh e.g. every 30–45 days; if a token expires the creator must reconnect.
- OAuth URL `https://www.instagram.com/oauth/authorize?client_id..&scope=instagram_business_basic,instagram_business_manage_insights&response_type=code` ; `force_reauth` param added 2025-06 [V].

### 1.3 Endpoints (Instagram Login, `graph.instagram.com/v2x.0`)
Profile:
- `GET /me?fields=user_id,username,account_type,followers_count,follows_count,media_count,profile_picture_url,biography` [I field names per IG User ref].
Media list (for URL resolution + avg views):
- `GET /me/media?fields=id,shortcode,permalink,media_type,timestamp,like_count,comments_count,thumbnail_url,caption&limit=50`
Media insights [V] — `GET /{media-id}/insights?metric=...`
- FEED: views, reach, likes, comments, saved, shares, reposts, total_interactions, follows, profile_visits, profile_activity
- REELS: views, reach, likes, comments, saved, shares, reposts, total_interactions, ig_reels_avg_watch_time, crossposted_views, facebook_views, reels_skip_rate
- STORY: views, reach, replies, shares, navigation, follows, profile_visits, link_clicks(FB Login only) — **only 24h**.
- Deprecated: `impressions` (media after 2024-07-02), `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count`, `video_views` — removed all versions 2025-04-21 [V]. Use `views`.
- Limits: up to 48h delay; empty set (not 0) when unavailable; no insights for album children; metrics kept 2 yrs; organic only (except total_* on FB Login) [V].
User insights [V] — `GET /{ig-user-id}/insights`
- Daily `metric_type=total_value`: reach, views, accounts_engaged, total_interactions, likes, comments, saves, shares, replies, reposts, follows_and_unfollows, profile_links_taps (breakdowns: media_product_type, follow_type, contact_button_type).
- Demographics: `follower_demographics`, `engaged_audience_demographics` with `period=lifetime&timeframe=this_month|this_week|prev_month&breakdown=age|gender|country|city` → top 45 only; requires ≥100 followers [V].
- Engagement rate is NOT an API field — compute: avg(likes+comments+saves+shares)/followers over last N posts (or /reach).

### 1.4 Resolve post URL → media id
- No documented lookup-by-shortcode endpoint [V]. oEmbed (token-free since 2026-05-15) no longer returns author/thumbnail fields (removed 2025-11-03) and doesn't give Graph media id [V changelog].
- **Working approach**: parse shortcode from `instagram.com/{p|reel|tv}/{SHORTCODE}`, then page through the creator's `/me/media?fields=id,shortcode,permalink` (with their token) and match. Cache map. Fallback: collab posts where creator is non-owner collaborator may only appear on owner's feed → require the owner's account or use Business Discovery (public counts only).
- IG Media also exposes `legacy_instagram_media_id` [V] (shortcode base64-decodes to legacy pk) — usable as secondary match.

### 1.5 Hashtag search (FB Login only) [V]
- `GET /ig_hashtag_search?user_id={ig-user-id}&q={tag}` → hashtag id
- `GET /{hashtag-id}/top_media?user_id=..&fields=id,caption,media_type,comments_count,like_count,permalink,timestamp,media_url`
- `GET /{hashtag-id}/recent_media?...` (posts within last 24h)
- `GET /{ig-user-id}/recently_searched_hashtags?limit=30`
- **30 unique hashtags per IG account per rolling 7 days**; repeats inside window free; recent_media/top_media calls count too (Aug 2026 doc update). No Stories, no emoji hashtags. Requires App Review of Instagram Public Content Access + `instagram_basic`. Uses Platform rate limit.
- No total post count/reach per hashtag — "hashtag intelligence" must be computed from sampled top/recent media (avg likes/comments, velocity, co-occurring tags). `media_url` may be omitted (copyrighted audio / downloads disabled) since 2026-07-30 [V].

### 1.6 Business Discovery (competitor public stats) [V]
- `GET /{own-ig-user-id}?fields=business_discovery.username(target){username,name,followers_count,media_count,biography,profile_picture_url,media.limit(25){id,timestamp,like_count,comments_count,view_count,permalink,media_type}}`
- Only for Business/Creator targets; not age-gated accounts; `view_count` (Reels, Business Discovery only, includes paid+organic, since 2026-04 includes crossposted views). No reach/saves/shares/demographics. Platform rate limit.
- Can be used to cross-check a sponsored post's public views/likes/comments without the creator's insights perm (e.g. if token lapses).

### 1.7 Rate limits [V]
- BUC (most IG endpoints): calls/24h = 4800 × impressions of that IG account (per account, ample for 6-hourly polling).
- Platform (Business Discovery, Hashtag): calls/hour = 200 × app DAU (app-wide).
- Headers: `X-Business-Use-Case-Usage` (incl. `estimated_time_to_regain_access` mins), `X-App-Usage`. Throttle codes 4, 17, 32, 613, 80002. Stop calling when hit; resume after estimated time.

### 1.8 Approvals (client must do)
1. Meta Developer account + **Business Portfolio** (Business Manager) in client's legal entity name.
2. **Business Verification** (GST cert / certificate of incorporation / utility bill, domain or phone verification). Meta says "a few days"; community reports 10 days–1 month+ [V forum].
3. Create app (Business type) → add "Instagram" product → Instagram Login and/or Facebook Login for Business.
4. Make ≥1 successful test call per permission (button stays grey until then; must be within 30 days before submission) [V].
5. **App Review for Advanced Access**: `instagram_business_basic`, `instagram_business_manage_insights` (+ for FB flavour `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`, **Instagram Public Content Access** feature for hashtag/BD). Needs privacy policy URL, data-deletion callback URL, screencast per permission, test credentials. Typical 5–15 business days per round; plan 2 rounds [I].
6. Annual **Data Use Checkup** + possible Data Access Renewal [I].
Total realistic: 3–6 weeks.

## 2. YouTube

### 2.1 Data API v3 (API key for public data) [V]
- Default quota 10,000 units/day/project, resets midnight PT.
- `videos.list?part=statistics,snippet,contentDetails&id=ID1,...,ID50` = **1 unit for up to 50 videos** → statistics: viewCount, likeCount, commentCount (favoriteCount always 0; dislikeCount private since 2021). No shares/saves.
- `channels.list?part=statistics,snippet,contentDetails&id=..|forHandle=@handle` = 1 unit → subscriberCount (rounded to 3 sig figs), viewCount, videoCount, hiddenSubscriberCount; uploads playlist id.
- `playlistItems.list` (uploads playlist) = 1 unit → recent videos for avg views. **Avoid `search.list` = 100 units.**
- Budget: 30k tracked videos polled 4×/day = 30000/50×4 = 2,400 units/day. Plenty.
- Shorts: no official field in Data API. Heuristic: `HEAD https://www.youtube.com/shorts/{id}` (200 = Short, 303 redirect = not) [I] + duration ≤180s. Official split via Analytics `creatorContentType` = SHORTS | VIDEO_ON_DEMAND | LIVE_STREAM | STORY [V]. Shorts view counting changed 2025-03-31 to count every start/replay [V].
- URL → id: parse `watch?v=`, `youtu.be/`, `/shorts/`, `/live/`.

### 2.2 YouTube Analytics API (OAuth, creator-owned) [V]
- Scopes: `https://www.googleapis.com/auth/youtube.readonly` (channel identity) + `https://www.googleapis.com/auth/yt-analytics.readonly`. Avoid `yt-analytics-monetary.readonly` unless revenue needed.
- `GET youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&metrics=views,likes,comments,shares,estimatedMinutesWatched,averageViewDuration,subscribersGained&dimensions=day&filters=video==ID`
- Demographics: `dimensions=ageGroup,gender&metrics=viewerPercentage`; geo: `dimensions=country&metrics=views`. Data lags ~1–2 days [I].
- Use `access_type=offline` → refresh token; tokens in "Testing" publishing status expire in 7 days [I – known Google rule] → must publish app.

### 2.3 Approvals
1. Google Cloud project in client org; enable YouTube Data API v3 + YouTube Analytics API.
2. OAuth consent screen: verified domain (Search Console), privacy policy, ToS, app homepage on that domain.
3. **Sensitive-scope verification** (YouTube scopes treated as sensitive [I third-party]): demo video (unlisted YouTube) showing OAuth flow + each scope's use; Google says 3–5 business days, other Google docs say "several weeks" [V].
4. **YouTube API Services compliance audit** (required before quota extension; must comply with YouTube API Developer Policies: e.g., refresh/delete stored API data per policy, show YouTube branding, no data sale). Only needed if >10k units/day. Takes weeks [I]. Repeated yearly.

## 3. Other platforms
- **Facebook Pages** (optional): `pages_read_engagement` + `read_insights` via FB Login; `/{page-id}?fields=followers_count,fan_count`, `/{post-id}/insights`. Low priority for Indian influencer market.
- **X/Twitter**: pay-per-use since Feb 2026 (~$0.005/post read; Basic $200 legacy retired) [V third-party+docs]. Skip MVP.
- **LinkedIn**: Community Management API partner-gated; creator analytics limited. Skip.
- **TikTok**: banned in India (2020). Skip; only if Velvet Pitch expands abroad.
- **Snapchat**: Public Profile API (Marketing API) — public endpoints for basic stats of any Public Profile; deeper insights if creator opts in/OAuths; partner-access gated [V developers.snap.com]. Phase 2.
- **Moj / Josh / ShareChat**: no public developer API found → manual screenshot/metrics entry + verification.

## 4. Third-party providers
| Provider | Model | Pricing (public/reported) | Use |
|---|---|---|---|
| Modash API | Discovery API (380M+ profiles: followers, ER, avg likes/views, audience demographics, fake-follower) + Raw API (live posts/reels/hashtags/comments) | Discovery from $16,200/yr; Raw from $10,000/yr; credits [V modash.io] | Discovery/vetting of non-connected creators, hashtag/competitor raw data |
| HypeAuditor | Audience quality score, demographics, fraud | Platform ~$299–1,500/mo; API add-on, quote only [I] | Fraud/audience quality |
| Phyllo / InsightIQ | Creator-permissioned connect SDK (Phyllo, Indian-founded) + InsightIQ discovery DB (350–400M profiles) | Custom; reported ~$199/mo entry, InsightIQ enterprise-only, ~$0.50/profile reported [I] | Outsource OAuth+app-review overhead for many platforms incl. YT/IG |
| Influencers.club | Discovery/enrichment API | Pro ~$208/mo published [I] | Cheap enrichment |
| Apify actors | Scrapers (pay per result) | IG post scraper ~$0.50–2.30 / 1k results [V apify listings] | Last-resort public counts |
- Get India-coverage numbers in writing from vendors (none publish).
- **Scraping risk**: Meta ToS bans automated collection; Meta v. Bright Data (N.D. Cal., Jan 2024) held logged-out scraping of public data didn't breach ToS, Meta dropped case — US-only, not precedent for India; Meta still blocks/IP-bans and sues logged-in scrapers. India **DPDP Rules 2025** notified 2025-11-13; core obligations effective ~2027-05-13 (18 months), consent-manager rule ~12 months [V news]. DPDP Act s.3(c)(ii) exempts personal data *made publicly available by the data principal* [I – verify with counsel], but derived profiling/storage of creators' data still needs notice/consent for onboarded users. Recommendation: no in-house scraping; if using vendors, require DPA + indemnity.

## 5. Architecture
- **Tables**: `social_accounts(id, user_id, platform, platform_user_id, username, account_type, scopes[], status, connected_at, last_synced_at)`; `oauth_tokens(account_id, access_token_enc, refresh_token_enc, expires_at, refresh_after, key_version)`; `profile_snapshots(account_id, captured_at, followers, following, media_count, avg_views_30d, er_30d, demographics_json)`; `tracked_posts(id, campaign_id, account_id, platform, url, shortcode/video_id, media_id, status, track_until, next_poll_at, fail_count)`; `post_metric_snapshots(tracked_post_id, captured_at, views, reach, likes, comments, shares, saves, raw_json)` (append-only, partition by month); `hashtag_queries(house_account_id, hashtag, first_queried_at)` to enforce 30/7d; `api_usage(platform, app/account, window, units)`.
- **Token security**: envelope encryption (KMS / libsodium secretbox; per-row DEK, master key in KMS/Vault), never log tokens, decrypt only in worker. Store granted scopes; handle revoke (Meta deauthorize + data-deletion callbacks; Google revoke).
- **Refresh jobs**: daily cron — IG tokens with `expires_at < now+15d` → refresh_access_token; YouTube refresh on demand (1h access tokens). On `OAuthException 190`/`invalid_grant` → mark `reauth_required`, notify creator (in-app + WhatsApp/email).
- **Scheduler**: queue (BullMQ / Cloud Tasks / Celery) with `next_poll_at`. Cadence: first 48h every 2–3h (growth curve), then every 6h to day 7, then every 12–24h to day 30 (saves quota; IG insights lag up to 48h anyway). Final "closing" snapshot at day 30 + day 31. Stories: poll hourly within 24h, then freeze.
- **Rate-limit handling**: read `X-Business-Use-Case-Usage`/`X-App-Usage`; if >80% slow down; on codes 4/17/32/613/80002 back off until `estimated_time_to_regain_access`; exponential backoff + jitter for 5xx; per-account and per-app token buckets; YouTube quota counter with daily budget and 403 `quotaExceeded` → pause till midnight PT. Batch YT 50 ids/call.
- **Verification/fraud**: compare insights snapshot growth vs public Business Discovery counts; flag sudden spikes.
- **Webhooks**: Meta app webhooks for deauthorize/data-deletion (required), `comments`/`mentions` optional (brand mention detection); story_insights only on FB Login. YouTube: PubSubHubbub feed for new uploads (no stats) to auto-detect posted video.
- **Fallback**: if token lost → Business Discovery (IG public counts) / Data API key (YT) to continue public metrics; mark source.

## Sources
- https://developers.facebook.com/docs/instagram-platform/overview
- https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights/
- https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights
- https://developers.facebook.com/docs/instagram-platform/reference/instagram-media
- https://developers.facebook.com/docs/instagram-platform/changelog
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery
- https://developers.facebook.com/docs/graph-api/overview/rate-limiting
- https://developers.facebook.com/docs/instagram-platform/app-review
- https://developers.facebook.com/docs/resp-plat-initiatives/appreview/FAQs
- https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498
- https://developers.google.com/youtube/v3/determine_quota_cost
- https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits
- https://developers.google.com/youtube/analytics/dimensions
- https://developers.google.com/youtube/analytics/authentication
- https://developers.google.com/youtube/reporting/revision_history
- https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- https://www.getphyllo.com/post/youtube-oauth-scopes
- https://www.modash.io/influencer-marketing-api
- https://influencers.club/compare/insightiq-api-vs-influencers-club-api
- https://www.hypeauditor.com/pricing
- https://www.favikon.com/blog/influencer-marketing-platform-pricing
- https://apify.com/apify/instagram-post-scraper/pricing
- https://apify.com/apidojo/instagram-scraper/pricing
- https://docs.x.com/x-api/getting-started/pricing
- https://developers.snap.com/api/marketing-api/Public-Profile-API/Introduction
- https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued
- https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months
